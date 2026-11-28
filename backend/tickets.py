"""Inter-NGO Need-Ticket store, WhatsApp/SMS intake parser, and surplus matcher."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from urllib.parse import quote

from .models import (
    AidCluster,
    District,
    NeedTicket,
    ParsedTicketFields,
    ParseTicketRequest,
    ParseTicketResponse,
    RegionCorridorId,
    TicketUrgency,
    Warehouse,
)
from .signals import haversine_road_km, load_raw_corridors


class TicketStore:
    """In-memory ticket & warehouse stock adjustment store (resettable for tests)."""

    def __init__(self) -> None:
        self._tickets: dict[RegionCorridorId, list[NeedTicket]] = {}
        self._warehouse_stock_overrides: dict[str, float] = {}
        self._counter: int = 300
        self._seed()

    def _seed(self) -> None:
        raw = load_raw_corridors()
        for corridor_id, cdata in raw["corridors"].items():
            wh_map = {w["id"]: w for w in cdata["warehouses"]}
            dist_map = {d["id"]: d for d in cdata["districts"]}
            seeded: list[NeedTicket] = []
            for t in cdata.get("initialTickets", []):
                wh = wh_map.get(t.get("matchedWarehouseId", ""))
                dist = dist_map.get(t["districtId"], {"name": t["districtId"]})
                wa_url = build_whatsapp_handoff_url(
                    ticket_id=t["id"],
                    ngo_name=t["ngoName"],
                    district_name=dist["name"],
                    item=t["item"],
                    quantity_kg=float(t["quantityKg"]),
                    matched_hub=wh["hubName"] if wh else "Nearest Surplus Hub",
                )
                seeded.append(
                    NeedTicket(
                        id=t["id"],
                        ngoName=t["ngoName"],
                        districtId=t["districtId"],
                        cluster=t["cluster"],
                        item=t["item"],
                        quantityKg=float(t["quantityKg"]),
                        urgency=t["urgency"],
                        status=t["status"],
                        matchedWarehouseId=t.get("matchedWarehouseId"),
                        whatsappUrl=wa_url,
                        rawIntakeText=t.get("rawIntakeText"),
                        createdAt=t["createdAt"],
                    )
                )
            self._tickets[corridor_id] = seeded  # type: ignore[index]

    def reset(self) -> None:
        self._tickets.clear()
        self._warehouse_stock_overrides.clear()
        self._counter = 300
        self._seed()

    def list_tickets(self, corridor: RegionCorridorId, cluster: AidCluster | None = None) -> list[NeedTicket]:
        items = self._tickets.get(corridor, [])
        if cluster is None:
            return list(items)
        return [t for t in items if t.cluster == cluster]

    def get_warehouse_overrides(self) -> dict[str, float]:
        return dict(self._warehouse_stock_overrides)

    def parse_and_create(
        self,
        req: ParseTicketRequest,
        districts: list[District],
        warehouses: list[Warehouse],
    ) -> ParseTicketResponse:
        text = req.rawText.strip()
        lower = text.lower()

        # 1. Detect Aid Cluster
        if any(k in lower for k in ("ors", "medicine", "meds", "vaccine", "antibiotic", "clinic", "malaria")):
            cluster: AidCluster = "medicine"
            default_item = "Essential Medicine & ORS Kits"
        elif any(k in lower for k in ("hygiene", "soap", "sanitary", "water", "wash", "chlorine", "pads")):
            cluster = "hygiene"
            default_item = "WASH & Hygiene Kits"
        else:
            cluster = "food"
            default_item = "Staple Grain (Maize / Wheat / Rice)"

        # 2. Extract specific item label
        item = default_item
        for kw, label in [
            ("rice", "Rice"),
            ("wheat", "Wheat Flour (Atta)"),
            ("maize", "Fortified Maize Flour"),
            ("beans", "Beans & Pulses"),
            ("flour", "Fortified Flour"),
            ("ors", "ORS & Rehydration Salts"),
            ("soap", "Hygiene & Soap Kits"),
            ("sanitary", "Women's Hygiene Kits"),
        ]:
            if kw in lower:
                item = label
                break

        # 3. Extract quantity in kg (supports "2,400 kg", "5 tons", "5000kg", "3.5 tonnes")
        qty_kg = 5000.0
        ton_match = re.search(r"(\d[\d,\.]*)\s*(?:metric\s+)?(?:tons?|tonnes?|mt)\b", lower)
        kg_match = re.search(r"(\d[\d,\.]*)\s*(?:kg|kgs|kilograms?)\b", lower)
        if ton_match:
            qty_kg = float(ton_match.group(1).replace(",", "")) * 1000.0
        elif kg_match:
            qty_kg = float(kg_match.group(1).replace(",", ""))

        # 4. Extract urgency
        if any(k in lower for k in ("critical", "urgent", "immediately", "out in", "today", "flood", "emergency")):
            urgency: TicketUrgency = "critical"
        elif any(k in lower for k in ("soon", "week", "rising", "friday", "running low")):
            urgency = "high"
        else:
            urgency = "normal"

        # 5. Match district by name token
        matched_district = districts[0]
        for d in districts:
            tokens = [tok for tok in re.split(r"[\s()/-]+", d.name.lower()) if len(tok) >= 3]
            if any(tok in lower for tok in tokens):
                matched_district = d
                break

        # 6. Auto-match best surplus warehouse (prefer flexible + matching cluster + sufficient stock + shortest distance)
        matched_wh = match_best_warehouse(matched_district, warehouses, qty_kg)

        self._counter += 1
        prefix = "KE" if req.corridor == "east_africa_kenya" else "IN"
        ticket_id = f"TKT-{prefix}-{self._counter}"
        ngo_name = req.ngoName or f"{matched_district.name.split(' ')[0]} Field Relief Partner"

        wa_url = build_whatsapp_handoff_url(
            ticket_id=ticket_id,
            ngo_name=ngo_name,
            district_name=matched_district.name,
            item=item,
            quantity_kg=qty_kg,
            matched_hub=matched_wh.hubName if matched_wh else "Regional Hub",
        )

        ticket = NeedTicket(
            id=ticket_id,
            ngoName=ngo_name,
            districtId=matched_district.id,
            cluster=cluster,
            item=item,
            quantityKg=round(qty_kg, 1),
            urgency=urgency,
            status="matched" if matched_wh else "open",
            matchedWarehouseId=matched_wh.id if matched_wh else None,
            whatsappUrl=wa_url,
            rawIntakeText=text,
            createdAt=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        )
        self._tickets.setdefault(req.corridor, []).insert(0, ticket)

        return ParseTicketResponse(
            ticket=ticket,
            parsedFields=ParsedTicketFields(
                districtName=matched_district.name,
                item=item,
                quantityKg=ticket.quantityKg,
                cluster=cluster,
                urgency=urgency,
            ),
        )

    def fulfill_ticket(
        self,
        ticket_id: str,
        warehouse_id: str | None = None,
    ) -> NeedTicket | None:
        raw = load_raw_corridors()
        for corridor_id, tickets in self._tickets.items():
            for idx, t in enumerate(tickets):
                if t.id == ticket_id:
                    wh_id = warehouse_id or t.matchedWarehouseId
                    if wh_id:
                        # Deduct fulfilled quantity from warehouse availableKg
                        base_avail = self._warehouse_stock_overrides.get(wh_id)
                        if base_avail is None:
                            for w in raw["corridors"][corridor_id]["warehouses"]:
                                if w["id"] == wh_id:
                                    base_avail = float(w["availableKg"])
                                    break
                        if base_avail is not None:
                            self._warehouse_stock_overrides[wh_id] = max(0.0, base_avail - t.quantityKg)

                    updated = t.model_copy(
                        update={
                            "status": "fulfilled",
                            "matchedWarehouseId": wh_id,
                        }
                    )
                    tickets[idx] = updated
                    return updated
        return None


def match_best_warehouse(
    district: District,
    warehouses: list[Warehouse],
    quantity_kg: float,
) -> Warehouse | None:
    """Pick closest feasible warehouse (prefer flexible or earmarked to this district)."""
    eligible = [
        w
        for w in warehouses
        if w.availableKg >= min(quantity_kg, 500.0)
        and (w.fundingType == "flexible" or w.earmarkedDistrictId == district.id)
    ]
    if not eligible:
        eligible = [w for w in warehouses if w.availableKg > 0]
    if not eligible:
        return None
    return min(eligible, key=lambda w: haversine_road_km(w.lat, w.lon, district.lat, district.lon))


def build_whatsapp_handoff_url(
    ticket_id: str,
    ngo_name: str,
    district_name: str,
    item: str,
    quantity_kg: float,
    matched_hub: str,
) -> str:
    msg = (
        f"[AegisAid Dispatch {ticket_id}] {ngo_name} in {district_name} needs "
        f"{quantity_kg:,.0f} kg of {item}. Matched surplus hub: {matched_hub}. "
        f"Reply CONFIRM to release pre-positioned stock."
    )
    return f"https://wa.me/?text={quote(msg)}"


ticket_store = TicketStore()
