import type { RegionCorridorId } from '../../../API_CONTRACT';

export interface PartnerContact {
  organization: string;
  role: string;
  email: string;
  phone: string;
}

const WAREHOUSE_CONTACTS: Record<string, PartnerContact> = {
  // North India (UP & Bihar)
  wh_lucknow_hub: {
    organization: 'Akshaya Patra Regional Partner',
    role: 'Lucknow Central Grain Depot',
    email: 'dispatch.lucknow@akshayapatra-relief.org',
    phone: '+91 522 248 1920',
  },
  wh_patna_hub: {
    organization: 'Bihar Child Relief Network',
    role: 'Patna River Corridor Depot',
    email: 'logistics@biharchildrelief.org',
    phone: '+91 612 223 4710',
  },
  wh_kanpur_earmarked: {
    organization: 'Ganga Nutrition Trust',
    role: 'Kanpur Grain Store',
    email: 'grants.kanpur@ganganutrition.org',
    phone: '+91 512 231 6045',
  },
  wh_lucknow_med: {
    organization: 'UP Rural Health Collective',
    role: 'Lucknow Essential Meds Hub',
    email: 'supply@upruralhealth.org',
    phone: '+91 522 261 8840',
  },
  wh_patna_wash: {
    organization: 'Dignity & Hygiene India',
    role: 'Patna Hygiene Hub',
    email: 'field.patna@dignityhygiene.org',
    phone: '+91 612 254 9180',
  },

  // East Africa (Kenya)
  wh_mombasa_port: {
    organization: 'East Africa Relief Collective',
    role: 'Mombasa Port Logistics Hub',
    email: 'port.ops@eareliefcollective.org',
    phone: '+254 41 222 8410',
  },
  wh_nairobi_central: {
    organization: 'Action Against Hunger Kenya',
    role: 'Nairobi Industrial Depot',
    email: 'warehouse.nbo@aah-kenya.org',
    phone: '+254 20 271 5390',
  },
  wh_eldoret_grain: {
    organization: 'Rift Valley Food Network',
    role: 'Eldoret Highland Granary',
    email: 'dispatch@riftvalleyfood.org',
    phone: '+254 53 206 3120',
  },
  wh_nakuru_earmarked: {
    organization: 'Save the Children Regional Hub',
    role: 'Nakuru Reserve Depot',
    email: 'nakuru.supply@savethechildren-ke.org',
    phone: '+254 51 221 4870',
  },
  wh_nairobi_med: {
    organization: 'AMREF Regional Cold-Chain',
    role: 'Nairobi Essential Meds Depot',
    email: 'coldchain@amref-regional.org',
    phone: '+254 20 699 3400',
  },
  wh_mombasa_med: {
    organization: 'MedAir East Africa',
    role: 'Mombasa ORS & Clinic Hub',
    email: 'meds.mombasa@medair-ea.org',
    phone: '+254 41 231 7620',
  },
  wh_nairobi_wash: {
    organization: 'WASH Alliance Kenya',
    role: 'Nairobi Hygiene & Water Hub',
    email: 'wash.ops@washalliance-ke.org',
    phone: '+254 20 387 1950',
  },
  wh_kisumu_wash: {
    organization: 'Lake Basin Dignity & WASH',
    role: 'Kisumu Hygiene Kit Reserve',
    email: 'kisumu@lakebasinwash.org',
    phone: '+254 57 202 6540',
  },

  // Fallback fixture hubs
  'lodwar-hub': {
    organization: 'Northern Relief Network',
    role: 'Lodwar Hub',
    email: 'lodwar@northernrelief.org',
    phone: '+254 54 212 0340',
  },
  'isiolo-hub': {
    organization: 'Community Nutrition Alliance',
    role: 'Isiolo Hub',
    email: 'isiolo@communitynutrition.org',
    phone: '+254 64 520 1180',
  },
};

const CORRIDOR_DESK_CONTACTS: Record<RegionCorridorId, PartnerContact> = {
  south_asia_up_bihar: {
    organization: 'UP–Bihar NGO Coordination Desk',
    role: 'Regional Logistics Desk',
    email: 'coordination.upbihar@aegisaid.org',
    phone: '+91 522 401 7720',
  },
  east_africa_kenya: {
    organization: 'Kenya Corridor Coordination Desk',
    role: 'Regional Logistics Desk',
    email: 'coordination.kenya@aegisaid.org',
    phone: '+254 20 271 8805',
  },
};

function slugifyOrg(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 22) || 'partner';
}

export function getWarehouseContact(
  warehouseId: string | undefined,
  fallbackOrg?: string,
  fallbackHub?: string,
  corridor: RegionCorridorId = 'south_asia_up_bihar',
): PartnerContact {
  if (warehouseId && WAREHOUSE_CONTACTS[warehouseId]) {
    return WAREHOUSE_CONTACTS[warehouseId];
  }
  const desk = CORRIDOR_DESK_CONTACTS[corridor];
  if (!fallbackOrg) return desk;
  const domain = `${slugifyOrg(fallbackOrg)}.org`;
  return {
    organization: fallbackOrg,
    role: fallbackHub ?? 'Partner Warehouse',
    email: `logistics@${domain}`,
    phone: corridor === 'south_asia_up_bihar' ? '+91 522 249 3310' : '+254 20 272 4190',
  };
}

export function getRequesterContact(
  ngoName: string,
  corridor: RegionCorridorId,
): PartnerContact {
  const domain = `${slugifyOrg(ngoName)}.org`;
  const hash = ngoName.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const suffix = String(1000 + (hash % 8999));
  return {
    organization: ngoName,
    role: 'Field Coordinator',
    email: `field@${domain}`,
    phone:
      corridor === 'south_asia_up_bihar'
        ? `+91 98390 ${suffix}`
        : `+254 722 41${suffix.slice(0, 4)}`,
  };
}

export function getCorridorDeskContact(corridor: RegionCorridorId): PartnerContact {
  return CORRIDOR_DESK_CONTACTS[corridor];
}
