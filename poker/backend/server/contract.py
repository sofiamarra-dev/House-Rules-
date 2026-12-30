"""Unico lugar que sabe onde fica o contrato."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # a pasta poker/
sys.path.append(str(ROOT / "contract"))
from mensagens import client_message, server_message

__all__ = ["ROOT", "client_message", "server_message"]
