import os
import io
import uuid
import difflib
from typing import List, Tuple, Dict, Optional
from PIL import Image, ImageOps
from fastapi import UploadFile, HTTPException
from sqlmodel import Session, select
from google import genai
from google.genai import types

from backend.database import RECEIPTS_DIR
from backend.models import (
    ExtractedItem,
    ReceiptExtractionResult,
    DuplicateFlag,
    ItemAlias,
    Item,
)

SYSTEM_INSTRUCTION = """
You are an expert AI auditor for Indian supermarket receipts (e.g., Reliance Smart, DMart, Nature's Basket, More, Spencers, local supermarkets).
You are analyzing 1 to 5 sequential, overlapping photos of a single long thermal receipt.

INSTRUCTIONS:
1. Stitch the photos in chronological top-to-bottom order.
2. IMPORTANT - Overlapping sections: If two consecutive photos overlap at the edges, do NOT duplicate rows that are simply photographed twice. Ignore repeated lines that are visible only because of photo overlap.
3. Genuine duplicates: If the receipt genuinely lists the same product twice as separate bill lines within the same continuous bill section, preserve both rows.
4. Extract every purchased grocery / household item:
   - raw_receipt_name: The exact uppercase/abbreviated text printed on the line item (e.g., "PREMIA TOOR DAL 1KG", "TATA SBN URAD GOTA 500G", "SURF EXCEL MATIC TOP 2KG").
   - brand: Infer the brand cleanly (e.g., "Premia", "Tata Sampann", "Aashirvaad", "Fortune", "Surf Excel", "Vim"). If unbranded or bulk produce, use "Unbranded".
   - generic_name: The normalized, simple Indian household commodity name (e.g., "Toor Dal", "Urad Dal", "Wheat Atta", "Sunflower Oil", "Detergent", "Dishwash Gel", "Salt", "Sugar").
   - category: One of: "Pulses & Grains", "Oils & Ghee", "Dairy", "Spices", "Cleaning", "Toiletries", "Snacks & Beverages", "Other".
   - kitchen_zone: One of: "Pantry", "Spice Rack", "Fridge", "Cleaning & Utility", "Bathroom".
   - qty: Numerical quantity purchased (e.g., 1, 2, 0.5).
   - unit: One of "kg", "g", "L", "ml", "pcs", "pack".
   - mrp: Original Maximum Retail Price if printed, else null.
   - net_price: The final discounted / charged amount paid for that row (not the MRP or discount amount).
5. Extract receipt metadata:
   - store_name: Supermarket name (e.g., "Reliance Smart", "DMart", "More Supermarket").
   - trip_date: Date printed on bill in YYYY-MM-DD format if present.
   - total_bill_amount: Total final net bill amount printed at the bottom.
"""

def save_and_preprocess_images(files: List[UploadFile]) -> Tuple[List[str], List[bytes]]:
    """
    Saves uploaded files to RECEIPTS_DIR, fixes EXIF orientation, resizes them with Pillow
    (max width 1600px, JPEG 85), and returns (saved_file_paths, jpeg_bytes_list).
    """
    if not files or len(files) == 0:
        raise HTTPException(status_code=400, detail="No receipt images provided")
    if len(files) > 5:
        raise HTTPException(status_code=400, detail="Maximum 5 receipt images allowed per scan")

    scan_id = uuid.uuid4().hex[:12]
    saved_paths: List[str] = []
    jpeg_bytes_list: List[bytes] = []

    for idx, file in enumerate(files):
        try:
            image = Image.open(file.file)
            image = ImageOps.exif_transpose(image)
            # Convert RGBA or CMYK to RGB
            if image.mode != "RGB":
                image = image.convert("RGB")

            # Resize if width > 1600px while maintaining aspect ratio
            max_width = 1600
            if image.width > max_width:
                aspect_ratio = image.height / image.width
                new_height = int(max_width * aspect_ratio)
                image = image.resize((max_width, new_height), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            image.save(buf, format="JPEG", quality=85)
            jpeg_bytes = buf.getvalue()

            filename = f"{scan_id}_{idx + 1}.jpg"
            dest_path = os.path.join(RECEIPTS_DIR, filename)
            with open(dest_path, "wb") as out_f:
                out_f.write(jpeg_bytes)

            saved_paths.append(dest_path)
            jpeg_bytes_list.append(jpeg_bytes)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to process image {file.filename}: {str(e)}")

    return saved_paths, jpeg_bytes_list

def parse_receipt_with_gemini(image_bytes_list: List[bytes]) -> ReceiptExtractionResult:
    """
    Calls Gemini Flash model via google-genai SDK with structured output schema.
    Sends compact JPEG bytes directly instead of PIL Images to avoid PNG re-encoding overhead.
    """
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key or not api_key.strip():
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY is not configured. Please set the GEMINI_API_KEY environment variable to use AI receipt scanning."
        )

    model_name = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"

    try:
        client = genai.Client(
            api_key=api_key.strip(),
            http_options=types.HttpOptions(timeout=90000),
        )

        prompt = "Analyze these sequential overlapping supermarket receipt photos, stitch them, extract all line items, net prices, and supermarket metadata according to the structured schema."
        image_parts = [
            types.Part.from_bytes(data=img_bytes, mime_type="image/jpeg")
            for img_bytes in image_bytes_list
        ]

        response = client.models.generate_content(
            model=model_name,
            contents=[*image_parts, prompt],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=ReceiptExtractionResult,
                system_instruction=SYSTEM_INSTRUCTION,
                temperature=0.1,
                thinking_config=types.ThinkingConfig(thinking_budget=0),
            )
        )

        if not response.text:
            raise ValueError("Gemini returned an empty response")

        # Parse structured result
        result = ReceiptExtractionResult.model_validate_json(response.text)
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI receipt parsing failed: {str(e)}")

def detect_duplicates_and_match_aliases(
    items: List[ExtractedItem],
    session: Session,
    active_trip_quantities: Optional[Dict[int, float]] = None
) -> Tuple[List[ExtractedItem], List[DuplicateFlag]]:
    """
    1. Alias matching: checks if raw_receipt_name or clean name exists in item_aliases or items.
    2. Duplicates detection: compares pairwise names (>85% SequenceMatcher or exact name + price).
    3. Quantity spikes: flags items with qty >= 3 or exceeding planned active trip qty.
    """
    # 1. Alias Matching
    # Fetch all aliases and items for fast lookup
    all_aliases = session.exec(select(ItemAlias)).all()
    alias_map = {a.raw_receipt_name.strip().upper(): a.item_id for a in all_aliases}

    all_items = session.exec(select(Item)).all()
    item_name_map = {i.name.strip().upper(): i.id for i in all_items}
    generic_name_map: Dict[str, int] = {}
    for i in all_items:
        g = i.generic_name.strip().upper()
        if g and g not in generic_name_map:
            generic_name_map[g] = i.id

    for item in items:
        raw_upper = item.raw_receipt_name.strip().upper()
        if raw_upper in alias_map:
            item.matched_item_id = alias_map[raw_upper]
            item.is_new = False
        elif raw_upper in item_name_map:
            item.matched_item_id = item_name_map[raw_upper]
            item.is_new = False
        else:
            # Check combined brand + generic or generic
            combined = f"{item.brand} {item.generic_name}".strip().upper()
            if combined in item_name_map:
                item.matched_item_id = item_name_map[combined]
                item.is_new = False
            elif item.generic_name.strip().upper() in generic_name_map:
                item.matched_item_id = generic_name_map[item.generic_name.strip().upper()]
                item.is_new = False
            else:
                item.matched_item_id = None
                item.is_new = True

    # 2. Pairwise Duplicate Detection
    flags: List[DuplicateFlag] = []
    n = len(items)

    for i in range(n):
        for j in range(i + 1, n):
            item1 = items[i]
            item2 = items[j]

            name1 = item1.raw_receipt_name.strip().upper()
            name2 = item2.raw_receipt_name.strip().upper()

            similarity = difflib.SequenceMatcher(None, name1, name2).ratio()
            exact_match = (name1 == name2 and abs(item1.net_price - item2.net_price) < 0.01)

            if exact_match or similarity > 0.85:
                flags.append(
                    DuplicateFlag(
                        type="duplicate",
                        message=f"Possible duplicate: '{item2.raw_receipt_name}' (₹{item2.net_price}) is {int(similarity * 100)}% similar to earlier row #{i + 1} '{item1.raw_receipt_name}' (₹{item1.net_price}).",
                        item_index=j,
                        raw_receipt_name=item2.raw_receipt_name,
                        similarity_index=i,
                    )
                )

    # 3. Quantity Spike Sanity Check
    for idx, item in enumerate(items):
        if item.qty >= 3:
            flags.append(
                DuplicateFlag(
                    type="quantity_spike",
                    message=f"Quantity spike sanity check: '{item.raw_receipt_name}' has quantity {item.qty} {item.unit}. Verify if not an accidental cashier double-scan.",
                    item_index=idx,
                    raw_receipt_name=item.raw_receipt_name,
                )
            )
        elif active_trip_quantities and item.matched_item_id in active_trip_quantities:
            needed = active_trip_quantities[item.matched_item_id]
            if item.qty > needed * 1.5 and item.qty >= 2:
                flags.append(
                    DuplicateFlag(
                        type="quantity_spike",
                        message=f"Quantity check: '{item.raw_receipt_name}' has billed qty {item.qty} {item.unit}, but active list requested {needed} {item.unit}.",
                        item_index=idx,
                        raw_receipt_name=item.raw_receipt_name,
                    )
                )

    return items, flags
