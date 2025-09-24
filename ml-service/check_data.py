import pandas as pd

# Load and inspect your dataset
df = pd.read_csv('../data/bangalore-cas-alerts.csv')

print("Dataset shape:", df.shape)
print("\nColumn names:")
print(df.columns.tolist())
print("\nFirst 5 rows:")
print(df.head())
print("\nData types:")
print(df.dtypes)

