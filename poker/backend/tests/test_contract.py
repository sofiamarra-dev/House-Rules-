"""O contrato aceita o que deve e recusa o que nao deve, em cada tipo de mensagem."""

import json

import pytest
from gerar_schema import PASTA, schemas
from mensagens import client_message, server_message
from pydantic import ValidationError

RULE = {
    "rule_id": "r1", "effect": "DEAD_SUIT", "trigger": "ON_FLOP", "target_seat": None,
    "duration": 2, "intent": "RAISE_STAKES", "evidence": {"signal": "BIG_POT", "value": 62},
    "suit": "h",
}
TURN = {
    "seat": 0, "actions": ["fold", "call", "raise"], "to_call": 40,
    "raise_options": [{"label": "POT", "amount": 200}, {"label": "ALL IN", "amount": 1900}],
    "time_limit_ms": 15000, "hand_name": "PAIR", "hand_strength": "OK",
}
SEATS = [
    {"seat": i, "name": name, "stack": 2000, "is_human": i == 0}
    for i, name in enumerate(["You", "Otto", "Nina", "Iris"])
]

# tipo: (payload valido, o que muda para ficar invalido, campo que o erro deve apontar)
# Campo "" = o erro e do payload inteiro, porque compara um campo com outro
SERVER = {
    "menu_state": (
        {"tapes": [{"name": "Otto", "style": "CALLER"}],
         "leaderboard": [{"name": "ANA", "hands": 7}]},
        {"leaderboard": [{"name": "ANA", "hands": 0}]}, "hands"),
    "table_snapshot": (
        {"seats": SEATS, "button": 1, "active_rules": [{**RULE, "hands_left": 2}]},
        {"active_rules": [RULE]}, "hands_left"),  # regra ativa sem dizer quanto falta
    "hand_started": (
        {"hand": 1, "button": 1, "blinds": [10, 20], "seed": 7}, {"blinds": [10]}, "1"),
    "cards_dealt": (
        {"seat": 2, "cards": [None, None], "visible": False},
        {"cards": ["As", "Td"]}, ""),  # carta escondida de NPC
    "action": (
        {"seat": 1, "kind": "call", "amount": 20, "stack": 1980, "pot": 50},
        {"stack": -20}, "stack"),
    "street": ({"name": "flop", "board": ["As", "Td", "7h"]}, {"board": ["As", "Td"]}, "board"),
    "turn_started": (TURN, {"time_limit_ms": 0}, "time_limit_ms"),
    "turn_timeout": ({"seat": 0}, {"seat": 4}, "seat"),
    "rule_announced": (RULE, {"duration": 4}, "duration"),
    "rule_active": ({"rule_id": "r1", "hands_left": 2}, {"hands_left": -1}, "hands_left"),
    "rule_expired": ({"rule_id": "r1", "hands_left": 0}, {"rule_id": None}, "rule_id"),
    "audience_changed": (
        {"value": 65, "goal": 100, "change": 15, "reaction": "GASP"}, {"value": 101}, ""),
    "pot_awarded": (
        {"winners": [{"seat": 0, "amount": 240}], "hand_name": None}, {"winners": []}, "winners"),
    "match_ended": (
        {"result": "ESCAPED", "name": "ANA", "hands": 7, "style": "BLUFFER"},
        {"result": "WON"}, "result"),
    "dealer_status": (
        {"status": "ok", "intent": "EXPOSE", "focus_seat": 2}, {"status": "sleeping"}, "status"),
    "metrics": (
        {"model": "qwen3.5:4b", "calls": 8, "latency_ms": 900, "cost": 0},
        {"latency_ms": -1}, "latency_ms"),
}
CLIENT = {
    "start_game": ({"name": "ANA"}, {"name": "ana"}, "name"),
    "player_action": (
        {"seat": 0, "kind": "raise", "amount": 200}, {"kind": "all_in"}, "kind"),
    "show_cards": ({"seat": 0}, {"seat": -1}, "seat"),
}
CASES = [
    pytest.param(adapter, envelope, type_, *example, id=type_)
    for adapter, envelope, examples in (
        (server_message, {"v": 1, "seq": 3, "t": 1200}, SERVER), (client_message, {"v": 1}, CLIENT))
    for type_, example in examples.items()
]
each_type = pytest.mark.parametrize("adapter, envelope, type_, good, change, field", CASES)


def error_of(adapter, message):
    with pytest.raises(ValidationError) as error:
        adapter.validate_json(json.dumps(message))
    assert error.value.error_count() == 1  # so o erro que o exemplo quis mostrar
    return error.value.errors()[0]["loc"]


def test_ha_exemplo_de_toda_mensagem():
    files = schemas()
    assert set(files["servidor.schema.json"]["discriminator"]["mapping"]) == set(SERVER)
    assert set(files["front.schema.json"]["discriminator"]["mapping"]) == set(CLIENT)


@each_type
def test_valida(adapter, envelope, type_, good, change, field):
    message = {**envelope, "type": type_, "payload": good}
    read = adapter.validate_json(json.dumps(message))
    assert read.model_dump(mode="json") == message  # nada some nem muda no caminho


@each_type
def test_invalida(adapter, envelope, type_, good, change, field):
    where = error_of(adapter, {**envelope, "type": type_, "payload": {**good, **change}})
    assert str(where[-1]) == (field or "payload")


@each_type
def test_campo_desconhecido_e_recusado(adapter, envelope, type_, good, change, field):
    where = error_of(adapter, {**envelope, "type": type_, "payload": {**good, "extra": 1}})
    assert where[-1] == "extra"


@pytest.mark.parametrize("adapter", [server_message, client_message])
def test_tipo_desconhecido_e_recusado(adapter):
    error_of(adapter, {"v": 1, "seq": 0, "t": 0, "type": "chat", "payload": {}})


def test_o_schema_exportado_esta_em_dia():
    for name, schema in schemas().items():
        saved = json.loads((PASTA / name).read_text(encoding="utf-8"))
        assert saved == schema, "rode python gerar_schema.py em poker/contract"
