
import argparse
import json
import re
import threading
from pathlib import Path

import numpy as np
import pandas as pd

# CONFIGURATION

DEFAULT_INPUT = "AppleOrderManagementIoT/data/apple_products.csv"
DEFAULT_OUTPUT = "AppleOrderManagementIoT/data/processed_apple_data.json"

REQUIRED_COLUMNS = [
    "Product Name",
    "Product URL",
    "Brand",
    "Sale Price",
    "Mrp",
    "Discount Percentage",
    "Number Of Ratings",
    "Number Of Reviews",
    "Upc",
    "Star Rating",
    "Ram",
]

NUMERIC_COLUMNS = [
    "Sale Price",
    "Mrp",
    "Discount Percentage",
    "Number Of Ratings",
    "Number Of Reviews",
]

EXPORT_COLUMNS = [
    "Product Name",
    "Model",
    "Series",
    "Color",
    "Storage",
    "Product URL",
    "Brand",
    "Sale Price",
    "Mrp",
    "Discount Percentage",
    "Number Of Ratings",
    "Number Of Reviews",
    "Upc",
    "Star Rating",
    "Ram",
    "Savings",
    "Actual Discount %",
    "Review-to-Rating Ratio (%)",
    "Price per Star",
]

# 1. DATA INGESTION

def ingest_data(source=DEFAULT_INPUT):
    """
    Accepts either a CSV file path or a Pandas DataFrame.
    Returns a copy of the input data.
    """

    if isinstance(source, pd.DataFrame):
        return source.copy()

    source_path = Path(source)

    if not source_path.exists():
        raise FileNotFoundError(
            f"Input file not found: {source_path}"
        )

    if source_path.suffix.lower() != ".csv":
        raise ValueError(
            "Input must be a CSV file or Pandas DataFrame."
        )

    return pd.read_csv(source_path)


# 2. PRODUCT METADATA PARSING

def parse_product_metadata(product_name: str) -> pd.Series:
    """
    Extracts the model, series, color, and storage
    from an Apple product name.

    Supports nested parentheses such as:
    Apple iPhone XR ((PRODUCT)RED, 128 GB)
    """

    if pd.isna(product_name):
        product_name = ""

    name = str(product_name).strip()

    # Remove Apple prefix regardless of capitalization.
    name = re.sub(
        r"^APPLE\s+",
        "",
        name,
        flags=re.IGNORECASE
    )

    model = ""
    color = ""
    storage = ""

    # Find the first balanced parenthetical group.
    start = name.find("(")

    if start != -1:
        depth = 0
        end = -1

        for index in range(start, len(name)):
            if name[index] == "(":
                depth += 1

            elif name[index] == ")":
                depth -= 1

                if depth == 0:
                    end = index
                    break

        if end != -1:
            model = name[:start].strip()

            metadata = name[start + 1:end].strip()

            # Remove only the outer parentheses.
            # Nested parentheses remain intact.
            parts = metadata.rsplit(",", 1)

            if len(parts) == 2:
                color = parts[0].strip()
                storage = parts[1].strip()
            else:
                color = metadata

    else:
        model = name.strip()

    # Identify Apple product series.
    series_patterns = [
        (r"\biphone\s+12\b", "iPhone 12"),
        (r"\biphone\s+11\b", "iPhone 11"),
        (r"\biphone\s+se\b", "iPhone SE"),
        (r"\biphone\s+xr\b", "iPhone XR"),
        (r"\biphone\s+xs\b", "iPhone XS"),
        (r"\biphone\s+8\b", "iPhone 8"),
    ]

    series = "Other"

    for pattern, series_name in series_patterns:
        if re.search(pattern, model, flags=re.IGNORECASE):
            series = series_name
            break

    return pd.Series({
        "Model": model,
        "Series": series,
        "Color": color,
        "Storage": storage,
    })

# 3. DATA CLEANING

def clean_data(df: pd.DataFrame) -> pd.DataFrame:
    """
    Validates required columns and cleans the dataset.
    """

    df = df.copy()

    missing_columns = [
        column
        for column in REQUIRED_COLUMNS
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"Missing required columns: {missing_columns}"
        )

    # Clean text columns.
    df["Product Name"] = (
        df["Product Name"]
        .fillna("")
        .astype(str)
        .str.strip()
    )

    df["Ram"] = (
        df["Ram"]
        .fillna("")
        .astype(str)
        .str.strip()
    )

    # Convert numeric columns.
    for column in NUMERIC_COLUMNS:
        df[column] = pd.to_numeric(
            df[column],
            errors="coerce"
        )

    df["Star Rating"] = pd.to_numeric(
        df["Star Rating"],
        errors="coerce"
    )

    # Preserve integer-style numeric fields.
    for column in NUMERIC_COLUMNS:
        df[column] = df[column].fillna(0).astype(int)

    # Extract product metadata.
    metadata = df["Product Name"].apply(
        parse_product_metadata
    )

    df[["Model", "Series", "Color", "Storage"]] = metadata

    return df

# 4. CALCULATIONS

def calculate_ratios(df: pd.DataFrame) -> pd.DataFrame:
    """
    Calculates savings, actual discount, review ratio,
    and price per star.
    """

    df = df.copy()

    # Savings.
    df["Savings"] = df["Mrp"] - df["Sale Price"]

    # Actual discount percentage.
    df["Actual Discount %"] = np.divide(
        df["Savings"] * 100,
        df["Mrp"],
        out=np.zeros(len(df), dtype=float),
        where=df["Mrp"].to_numpy() != 0
    )

    # Review-to-rating ratio.
    df["Review-to-Rating Ratio (%)"] = np.divide(
        df["Number Of Reviews"] * 100,
        df["Number Of Ratings"],
        out=np.zeros(len(df), dtype=float),
        where=df["Number Of Ratings"].to_numpy() != 0
    )

    # Price per star.
    df["Price per Star"] = np.divide(
        df["Sale Price"],
        df["Star Rating"],
        out=np.zeros(len(df), dtype=float),
        where=df["Star Rating"].fillna(0).to_numpy() != 0
    )

    return df

# 5. SUMMARY GENERATION

def generate_summary(df: pd.DataFrame) -> dict:
    """
    Generates the overall analytics summary.
    """

    if df.empty:
        return {
            "total_skus": 0,
            "mean_sale_price": 0,
            "median_sale_price": 0,
            "mean_mrp": 0,
            "mean_discount_pct": 0,
            "mean_savings": 0,
            "total_ratings": 0,
            "total_reviews": 0,
            "overall_review_to_rating_ratio": 0,
            "mean_star_rating": 0,
        }

    total_ratings = df["Number Of Ratings"].sum()
    total_reviews = df["Number Of Reviews"].sum()

    overall_ratio = (
        (total_reviews / total_ratings) * 100
        if total_ratings != 0
        else 0
    )

    return {
        "total_skus": int(len(df)),

        "mean_sale_price": round(
            df["Sale Price"].mean(), 2
        ),

        "median_sale_price": round(
            df["Sale Price"].median(), 2
        ),

        "mean_mrp": round(
            df["Mrp"].mean(), 2
        ),

        "mean_discount_pct": round(
            df["Discount Percentage"].mean(), 2
        ),

        "mean_savings": round(
            df["Savings"].mean(), 2
        ),

        "total_ratings": int(total_ratings),

        "total_reviews": int(total_reviews),

        "overall_review_to_rating_ratio": round(
            overall_ratio, 2
        ),

        "mean_star_rating": round(
            df["Star Rating"].mean(), 2
        ),
    }

# 6. JSON EXPORT

def export_json(
    df: pd.DataFrame,
    output_json=DEFAULT_OUTPUT
):
    """
    Exports the processed dataset into JSON format.
    """

    output_path = Path(output_json)

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    # Ensure the expected output columns exist.
    missing_columns = [
        column
        for column in EXPORT_COLUMNS
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"Cannot export. Missing columns: {missing_columns}"
        )

    records_df = df[EXPORT_COLUMNS].copy()

    # Convert missing values to JSON null.
    records_df = records_df.astype(object).where(
        pd.notna(records_df),
        None
    )

    records = records_df.to_dict(orient="records")

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(
            records,
            file,
            indent=4,
            ensure_ascii=False,
            allow_nan=False
        )

    print(f"JSON successfully exported to: {output_path}")

# 7. MAIN PIPELINE


def run_pipeline(
    csv_path=DEFAULT_INPUT,
    output_json=DEFAULT_OUTPUT
):
    """
    Executes the complete data processing pipeline.

    Accepts:
    - CSV file path
    - Pandas DataFrame
    """

    print("\nStarting Apple Store Analytics Pipeline...")

    # Step 1: Ingest data.
    df = ingest_data(csv_path)

    print(f"Loaded {len(df)} records.")

    # Step 2: Clean data.
    df = clean_data(df)

    print("Data cleaning completed.")

    # Step 3: Calculate analytics.
    df = calculate_ratios(df)

    print("Calculations completed.")

    # Step 4: Export processed data.
    export_json(df, output_json)

    # Step 5: Generate summary.
    summary = generate_summary(df)

    print("\n========== ANALYTICS SUMMARY ==========")

    for key, value in summary.items():
        print(f"{key}: {value}")

    print("=======================================\n")

    return summary


# ============================================================
# 8. CSV WATCHER
# ============================================================

def watch_csv(
    csv_path=DEFAULT_INPUT,
    output_json=DEFAULT_OUTPUT
):
    """
    Automatically reruns the pipeline when the CSV changes.

    Requires:
        pip install watchdog
    """

    try:
        from watchdog.events import FileSystemEventHandler
        from watchdog.observers import Observer

    except ImportError:
        raise ImportError(
            "Watch mode requires watchdog. "
            "Install it using: pip install watchdog"
        )

    input_path = Path(csv_path).resolve()

    if not input_path.exists():
        raise FileNotFoundError(
            f"Input CSV not found: {input_path}"
        )

    lock = threading.Lock()
    timer = None
    stopped = False

    def process_csv():
        nonlocal stopped

        with lock:
            if stopped:
                return

        try:
            print("\nCSV change detected. Reprocessing...")
            run_pipeline(input_path, output_json)

        except Exception as error:
            print(f"Pipeline error: {error}")

    def schedule_processing():
        nonlocal timer

        with lock:
            if stopped:
                return

            if timer is not None:
                timer.cancel()

            # Wait for the file to finish saving.
            timer = threading.Timer(
                1.5,
                process_csv
            )

            timer.daemon = True
            timer.start()

    class CSVHandler(FileSystemEventHandler):

        def on_modified(self, event):
            if not event.is_directory:
                if Path(event.src_path).resolve() == input_path:
                    schedule_processing()

        def on_created(self, event):
            if not event.is_directory:
                if Path(event.src_path).resolve() == input_path:
                    schedule_processing()

        def on_moved(self, event):
            if not event.is_directory:
                if Path(event.dest_path).resolve() == input_path:
                    schedule_processing()

    # Initial processing.
    run_pipeline(input_path, output_json)

    observer = Observer()

    observer.schedule(
        CSVHandler(),
        str(input_path.parent),
        recursive=False
    )

    observer.start()

    print("\nWatching CSV file for changes...")
    print(f"File: {input_path}")
    print("Press CTRL + C to stop.\n")

    try:
        while True:
            threading.Event().wait(1)

    except KeyboardInterrupt:
        print("\nStopping CSV watcher...")

    finally:
        with lock:
            stopped = True

            if timer is not None:
                timer.cancel()

        observer.stop()
        observer.join()

        print("CSV watcher stopped.")


# 9. COMMAND-LINE INTERFACE

def main():

    parser = argparse.ArgumentParser(
        description="Apple Store Liquid Glass Analytics Pipeline"
    )

    parser.add_argument(
        "--input",
        default=DEFAULT_INPUT,
        help="Path to the input CSV file."
    )

    parser.add_argument(
        "--output",
        default=DEFAULT_OUTPUT,
        help="Path to the output JSON file."
    )

    parser.add_argument(
        "--watch",
        action="store_true",
        help="Automatically rerun the pipeline when the CSV changes."
    )

    args = parser.parse_args()

    if args.watch:
        watch_csv(
            csv_path=args.input,
            output_json=args.output
        )

    else:
        run_pipeline(
            csv_path=args.input,
            output_json=args.output
        )

# 10. EXECUTION

if __name__ == "__main__":
    main()
