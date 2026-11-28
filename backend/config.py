"""Backend configuration and environment variables."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(REPO_ROOT / ".env")

MOCK_MODE: bool = os.getenv("MOCK_MODE", "true").strip().lower() in ("1", "true", "yes")
BACKEND_PORT: int = int(os.getenv("BACKEND_PORT", "8000"))
OPENAI_API_KEY: str | None = os.getenv("OPENAI_API_KEY") or None
DATA_PATH: Path = REPO_ROOT / "data" / "corridors.json"

# Economic & OR constants (peer-reviewed baselines)
# Baffes & Dennis (2013): long-run food price elasticity wrt crude oil ~= 0.25
OIL_TO_FOOD_ELASTICITY: float = 0.25
# Reference baseline Brent price (USD/bbl) for computing oil shock delta
BASELINE_BRENT_USD_BBL: float = 80.0
# Dillon & Barrett (2016): baseline truck freight rate in East Africa (~$0.00018/kg/km = $0.18/ton-km)
BASE_FREIGHT_USD_PER_KG_KM: float = 0.00018
# Surge emergency freight multiplier during active crisis
SURGE_FREIGHT_MULTIPLIER: float = 1.45
# Road tortuosity factor to convert great-circle Haversine km -> approximate road km
ROAD_TORTUOSITY_FACTOR: float = 1.28
