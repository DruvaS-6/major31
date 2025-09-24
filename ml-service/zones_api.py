from flask import Flask, jsonify
from flask_cors import CORS
import json

app = Flask(__name__)
CORS(app)

@app.route('/zones', methods=['GET'])
def get_zones():
    """Get all accident zones"""
    try:
        with open('accident_zones.json', 'r') as f:
            zones = json.load(f)
        return jsonify(zones)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/stats', methods=['GET'])
def get_stats():
    """Get dataset statistics"""
    try:
        with open('dataset_stats.json', 'r') as f:
            stats = json.load(f)
        return jsonify(stats)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    print("Starting Accident Zones API...")
    print("Zones endpoint: http://localhost:5000/zones")
    print("Stats endpoint: http://localhost:5000/stats")
    app.run(host='0.0.0.0', port=5000, debug=True)
