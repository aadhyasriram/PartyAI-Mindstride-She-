import json

from flask import Flask, jsonify, request
from excel_parser import (
    excel_bytes_to_sqlite,
    get_alert_decisions,
    get_baselines,
)
import pandas as pd

app = Flask(__name__)
