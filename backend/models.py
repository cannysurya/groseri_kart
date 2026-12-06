from typing import Optional, List
from datetime import datetime, date, timezone
from pydantic import BaseModel
from sqlmodel import SQLModel, Field

class ItemBase(SQLModel):
    name: str = Field(index=True, unique=True)
    generic_name: str = Field(default="", index=True)
    brand: str = Field(default="Unbranded")
    last_store: Optional[str] = None
    category: str
    kitchen_zone: str
    default_unit: str = Field(default="kg")
    is_staple: bool = Field(default=True)

class Item(ItemBase, table=True):
    __tablename__ = "items"
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ItemCreate(ItemBase):
    pass

class ItemUpdate(SQLModel):
    name: Optional[str] = None
    generic_name: Optional[str] = None
    brand: Optional[str] = None
    last_store: Optional[str] = None
    category: Optional[str] = None
    kitchen_zone: Optional[str] = None
    default_unit: Optional[str] = None
    is_staple: Optional[bool] = None

class ItemRead(ItemBase):
    id: int
    created_at: datetime
    last_paid_price: Optional[float] = None
    last_unit_price: Optional[float] = None
    last_store: Optional[str] = None
    last_trip_date: Optional[date] = None

class ItemAlias(SQLModel, table=True):
    __tablename__ = "item_aliases"
    id: Optional[int] = Field(default=None, primary_key=True)
    item_id: int = Field(foreign_key="items.id", index=True)
    raw_receipt_name: str = Field(unique=True, index=True)

class ReceiptAudit(SQLModel, table=True):
    __tablename__ = "receipt_audits"
    id: Optional[int] = Field(default=None, primary_key=True)
    list_id: Optional[int] = Field(default=None, foreign_key="shopping_lists.id", nullable=True)
    store_name: str = Field(default="Reliance Smart")
    trip_date: date = Field(default_factory=date.today)
    image_paths: str = Field(default="[]")  # JSON string
    raw_extracted_json: str = Field(default="{}")  # JSON string
    flagged_duplicates: str = Field(default="[]")  # JSON string
    status: str = Field(default="pending_review")  # "pending_review" or "confirmed"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ShoppingListBase(SQLModel):
    store_name: str = Field(default="Reliance Smart")
    trip_date: date = Field(default_factory=date.today)
    status: str = Field(default="active")  # "active" or "completed"
    total_bill_amount: Optional[float] = None

class ShoppingList(ShoppingListBase, table=True):
    __tablename__ = "shopping_lists"
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ShoppingListUpdate(SQLModel):
    store_name: Optional[str] = None
    trip_date: Optional[date] = None

class ShoppingListComplete(SQLModel):
    total_bill_amount: Optional[float] = None

class ListItemBase(SQLModel):
    item_id: int = Field(foreign_key="items.id", index=True)
    needed_qty: float = Field(default=1.0)
    unit: str
    is_checked_in_cart: bool = Field(default=False)
    price_paid: Optional[float] = None
    unit_price: Optional[float] = None

class ListItem(ListItemBase, table=True):
    __tablename__ = "list_items"
    id: Optional[int] = Field(default=None, primary_key=True)
    list_id: int = Field(foreign_key="shopping_lists.id", index=True)

class ListItemCreate(SQLModel):
    item_id: int
    needed_qty: float = 1.0
    unit: Optional[str] = None

class ListItemUpdate(SQLModel):
    is_checked_in_cart: Optional[bool] = None
    needed_qty: Optional[float] = None
    unit: Optional[str] = None
    price_paid: Optional[float] = None

class BrandPriceInfo(BaseModel):
    brand: str
    item_name: str
    last_store: Optional[str] = None
    last_unit_price: Optional[float] = None
    last_paid_price: Optional[float] = None
    last_trip_date: Optional[date] = None
    unit: str


class StoreComparisonSummary(BaseModel):
    cheapest_store: str
    cheapest_avg_price: float
    savings_per_unit: float
    normalized_unit: str = "kg"
    compared_store: Optional[str] = None


class PriceHistoryPoint(BaseModel):
    trip_date: date
    store_name: str
    brand: str
    item_name: str
    qty: float
    unit: str
    price_paid: float
    unit_price: float


class PriceHistorySummary(BaseModel):
    min_unit_price: Optional[float] = None
    min_store: Optional[str] = None
    min_date: Optional[date] = None
    max_unit_price: Optional[float] = None
    avg_unit_price: Optional[float] = None
    latest_unit_price: Optional[float] = None
    latest_store: Optional[str] = None


class PriceHistoryResponse(BaseModel):
    generic_name: str
    normalized_unit: str
    brands: List[str] = []
    stores: List[str] = []
    summary: PriceHistorySummary
    points: List[PriceHistoryPoint] = []


class StorePriceStats(BaseModel):
    store_name: str
    avg_unit_price: float
    latest_unit_price: float
    last_bought_date: date
    purchase_count: int


class StoreComparisonItem(BaseModel):
    generic_name: str
    normalized_unit: str
    cheapest_store: str
    cheapest_avg_price: float
    savings_per_unit: float
    compared_store: Optional[str] = None
    stores: List[StorePriceStats] = []


class MonthlySpendItem(BaseModel):
    month: str
    total: float
    by_store: dict[str, float] = {}

class ListItemRead(ListItemBase):
    id: int
    list_id: int
    # Enriched item details
    item_name: str
    generic_name: str = ""
    brand: str = "Unbranded"
    category: str
    kitchen_zone: str
    default_unit: str
    is_staple: bool
    # Enriched price memory from previous completed trip
    last_paid_price: Optional[float] = None
    last_unit_price: Optional[float] = None
    last_store: Optional[str] = None
    last_trip_date: Optional[date] = None
    # Brand prices for generic comparison
    brand_price_history: List[BrandPriceInfo] = []
    # Store-to-store comparison if history exists across 2+ stores
    store_comparison: Optional[StoreComparisonSummary] = None

class ShoppingListRead(ShoppingListBase):
    id: int
    created_at: datetime
    items: list[ListItemRead] = []

class ShoppingListSummary(ShoppingListBase):
    id: int
    created_at: datetime
    item_count: int = 0
    checked_count: int = 0

# --- Receipt Extraction Schemas ---

class ExtractedItem(BaseModel):
    raw_receipt_name: str
    brand: str = "Unbranded"
    generic_name: str
    category: str = "Pulses & Grains"
    kitchen_zone: str = "Pantry"
    qty: float = 1.0
    unit: str = "kg"
    mrp: Optional[float] = None
    net_price: float
    matched_item_id: Optional[int] = None
    is_new: bool = True

class ReceiptExtractionResult(BaseModel):
    store_name: Optional[str] = "Reliance Smart"
    trip_date: Optional[str] = None
    total_bill_amount: Optional[float] = None
    items: List[ExtractedItem] = []

class DuplicateFlag(BaseModel):
    type: str  # "duplicate" | "quantity_spike"
    message: str
    item_index: int
    raw_receipt_name: str
    similarity_index: Optional[int] = None

class ReceiptScanResponse(BaseModel):
    audit_id: int
    store_name: str
    trip_date: str
    total_bill_amount: Optional[float] = None
    items: List[ExtractedItem]
    flags: List[DuplicateFlag]

class ReceiptConfirmItem(BaseModel):
    raw_receipt_name: str
    brand: str = "Unbranded"
    generic_name: str
    category: str = "Pulses & Grains"
    kitchen_zone: str = "Pantry"
    qty: float = 1.0
    unit: str = "kg"
    net_price: float
    matched_item_id: Optional[int] = None

class ReceiptConfirmPayload(BaseModel):
    store_name: str = "Reliance Smart"
    trip_date: Optional[date] = None
    total_bill_amount: Optional[float] = None
    items: List[ReceiptConfirmItem]


def get_normalized_unit_label(unit: str) -> str:
    """
    Derives a consistent display unit (kg for g/kg, L for ml/L, pc for pcs/pack).
    """
    u = (unit or "").lower().strip()
    if u in ("g", "kg"):
        return "kg"
    elif u in ("ml", "l", "ltr", "litre", "liter"):
        return "L"
    elif u in ("pcs", "pc", "pack"):
        return "pc"
    return unit.strip() or "pc"


def normalize_unit_price(price_paid: Optional[float], needed_qty: float, unit: str) -> Optional[float]:
    """
    Normalizes price per 1 kg (for g/kg), 1 L (for ml/L), or 1 pc/pack for fair comparison.
    """
    if price_paid is None or needed_qty <= 0:
        return None
    u = unit.lower().strip()
    if u == "kg":
        return round(price_paid / needed_qty, 2)
    elif u == "g":
        # price per 1 kg (1000g)
        return round((price_paid / needed_qty) * 1000.0, 2)
    elif u in ("l", "ltr", "litre", "liter"):
        return round(price_paid / needed_qty, 2)
    elif u == "ml":
        # price per 1 L (1000ml)
        return round((price_paid / needed_qty) * 1000.0, 2)
    else:
        # pcs, pack, etc.
        return round(price_paid / needed_qty, 2)
