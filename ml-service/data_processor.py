import pandas as pd
import numpy as np
import json
from sklearn.cluster import DBSCAN
from sklearn.preprocessing import LabelEncoder

def process_cas_data():
    """Process Intel CAS dataset and create accident zones"""
    
    # Load your dataset with correct column names
    df = pd.read_csv('../data/bangalore-cas-alerts.csv')
    
    print(f"Loaded {len(df)} CAS alert records")
    
    # Rename columns for easier handling
    df = df.rename(columns={
        'deviceCode_deviceCode': 'deviceCode',
        'deviceCode_location_latitude': 'latitude',
        'deviceCode_location_longitude': 'longitude', 
        'deviceCode_location_wardName': 'wardName',
        'deviceCode_pyld_alarmType': 'alarmType',
        'deviceCode_pyld_speed': 'speed',
        'deviceCode_time_recordedTime_$date': 'recordedTime'
    })
    
    # Parse timestamp
    df['recordedTime'] = pd.to_datetime(df['recordedTime'])
    df['hour'] = df['recordedTime'].dt.hour
    df['day_of_week'] = df['recordedTime'].dt.dayofweek
    
    # Updated risk scoring based on your actual alarm types
    risk_mapping = {
        'UFCW': 0.85,            # Urban Forward Collision Warning - High
        'FCW': 0.9,              # Forward Collision Warning - Very High  
        'PCW': 0.9,              # Pedestrian Collision Warning - Very High
        'HMW': 0.6,              # Headway Monitoring - Medium
        'LDWL': 0.4,             # Lane Departure Left - Lower
        'LDWR': 0.4,             # Lane Departure Right - Lower  
        'Overspeed': 0.7         # Speed violations - High
    }
    
    print(f"\nAlarm type distribution:")
    for alarm_type, count in df['alarmType'].value_counts().items():
        print(f"{alarm_type}: {count:,} alerts")
    
    df['risk_score'] = df['alarmType'].map(risk_mapping).fillna(0.5)
    
    # Create risk categories
    df['risk_category'] = pd.cut(df['risk_score'], 
                                bins=[0, 0.5, 0.7, 1.0], 
                                labels=['low', 'medium', 'high'])
    
    # Remove any rows with invalid coordinates
    df = df.dropna(subset=['latitude', 'longitude'])
    df = df[(df['latitude'] != 0) & (df['longitude'] != 0)]
    
    print(f"After cleaning: {len(df)} records")
    
    # MEMORY FIX: Sample data for clustering (take every 10th record to reduce memory usage)
    sample_size = min(20000, len(df))  # Use max 20k records for clustering
    df_sample = df.sample(n=sample_size, random_state=42)
    print(f"Using {len(df_sample)} records for clustering (memory optimization)")
    
    # Geographic clustering to find hotspots
    coords = df_sample[['latitude', 'longitude']].values
    
    # DBSCAN clustering with optimized parameters
    print("Starting geographic clustering...")
    clustering = DBSCAN(eps=0.008, min_samples=15).fit(coords)  # Slightly bigger clusters
    df_sample['cluster'] = clustering.labels_
    
    # Remove noise points (cluster = -1)
    clustered_df = df_sample[df_sample['cluster'] != -1]
    
    print(f"Found {len(clustered_df['cluster'].unique())} accident hotspot clusters")
    
    if len(clustered_df) == 0:
        print("No clusters found! Creating zones based on top wards instead...")
        # Fallback: create zones from top wards
        top_wards = df['wardName'].value_counts().head(20)
        zones = []
        
        for ward_name, count in top_wards.items():
            ward_data = df[df['wardName'] == ward_name]
            avg_risk = ward_data['risk_score'].mean()
            risk_category = 'high' if avg_risk >= 0.7 else 'medium' if avg_risk >= 0.5 else 'low'
            
            zone = {
                'lat': float(ward_data['latitude'].mean()),
                'lng': float(ward_data['longitude'].mean()),
                'wardName': ward_name,
                'riskLevel': risk_category,
                'riskScore': float(avg_risk),
                'primaryAlarmType': ward_data['alarmType'].mode()[0],
                'alertRadius': 400,
                'totalAlerts': int(count),
                'avgSpeed': float(ward_data['speed'].mean()),
                'peakHours': ward_data['hour'].mode().tolist()[:2],
                'alarmTypeCounts': ward_data['alarmType'].value_counts().to_dict()
            }
            zones.append(zone)
    else:
        # Create zone data by aggregating clusters
        zones = []
        for cluster_id in clustered_df['cluster'].unique():
            cluster_data = clustered_df[clustered_df['cluster'] == cluster_id]
            
            # Get all data for this geographic area (not just sample)
            lat_center = cluster_data['latitude'].mean()
            lng_center = cluster_data['longitude'].mean()
            
            # Find all records near this cluster center
            nearby_data = df[
                (abs(df['latitude'] - lat_center) < 0.01) & 
                (abs(df['longitude'] - lng_center) < 0.01)
            ]
            
            if len(nearby_data) == 0:
                nearby_data = cluster_data
            
            # Get most common ward name for this cluster
            ward_name = nearby_data['wardName'].mode()[0] if len(nearby_data['wardName'].mode()) > 0 else 'Unknown'
            
            # Get most dangerous alarm type in this cluster
            top_alarm = nearby_data['alarmType'].mode()[0]
            
            # Calculate average risk and determine category
            avg_risk = nearby_data['risk_score'].mean()
            risk_category = 'high' if avg_risk >= 0.7 else 'medium' if avg_risk >= 0.5 else 'low'
            
            # Get peak hours for accidents in this zone
            peak_hours = nearby_data['hour'].mode().tolist()[:2]
            
            zone = {
                'lat': float(lat_center),
                'lng': float(lng_center),
                'wardName': ward_name,
                'riskLevel': risk_category,
                'riskScore': float(avg_risk),
                'primaryAlarmType': top_alarm,
                'alertRadius': 400,  # 400m warning radius
                'totalAlerts': int(len(nearby_data)),
                'avgSpeed': float(nearby_data['speed'].mean()) if not nearby_data['speed'].isna().all() else 0,
                'peakHours': peak_hours,
                'alarmTypeCounts': nearby_data['alarmType'].value_counts().to_dict()
            }
            
            zones.append(zone)
    
    # Sort by risk score (highest first)
    zones = sorted(zones, key=lambda x: x['riskScore'], reverse=True)
    
    print(f"\nCreated {len(zones)} accident zones")
    print(f"High risk zones: {len([z for z in zones if z['riskLevel'] == 'high'])}")
    print(f"Medium risk zones: {len([z for z in zones if z['riskLevel'] == 'medium'])}")
    print(f"Low risk zones: {len([z for z in zones if z['riskLevel'] == 'low'])}")
    
    # Show top 5 most dangerous zones
    print(f"\nTop 5 most dangerous zones:")
    for i, zone in enumerate(zones[:5]):
        print(f"{i+1}. {zone['wardName']} - {zone['primaryAlarmType']} - {zone['totalAlerts']} alerts - Risk: {zone['riskScore']:.2f}")
    
    # Save processed zones
    with open('accident_zones.json', 'w') as f:
        json.dump(zones, f, indent=2)
    
    # Save statistics
    stats = {
        'total_alerts': int(len(df)),
        'total_zones': len(zones),
        'alarm_type_distribution': df['alarmType'].value_counts().to_dict(),
        'risk_distribution': df['risk_category'].value_counts().to_dict(),
        'top_wards': df['wardName'].value_counts().head(10).to_dict(),
        'processing_date': pd.Timestamp.now().isoformat()
    }
    
    with open('dataset_stats.json', 'w') as f:
        json.dump(stats, f, indent=2)
    
    print("\n=== Dataset Statistics ===")
    print(f"Total CAS alerts processed: {stats['total_alerts']:,}")
    print(f"Accident zones created: {stats['total_zones']}")
    print(f"Top alarm types: {list(stats['alarm_type_distribution'].keys())[:3]}")
    print(f"Most dangerous wards: {list(stats['top_wards'].keys())[:3]}")
    
    return zones

if __name__ == '__main__':
    zones = process_cas_data()
    print(f"\nProcessing complete! {len(zones)} zones saved to accident_zones.json")
