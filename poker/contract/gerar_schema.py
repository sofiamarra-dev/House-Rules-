"""Exporta o formato das mensagens em JSON Schema, para o front gerar os tipos.

Rode com: python gerar_schema.py
Rode de novo sempre que mudar o mensagens.py: um teste avisa se o arquivo ficou velho.

O schema nao leva as regras que comparam campos, como a que proibe mandar a carta escondida
de um NPC. Essas so o mensagens.py confere.
"""

import json
from pathlib import Path

from mensagens import client_message, server_message

PASTA = Path(__file__).parent


def schemas() -> dict[str, dict]:
    """Nome do arquivo -> schema."""
    servidor = server_message.json_schema()
    front = client_message.json_schema()
    # O pydantic trata campo com valor padrao como opcional. Mas o servidor sempre manda
    # todos, e sem o `type` ninguem sabe que mensagem e.
    for tipo in servidor["$defs"].values():
        if "properties" in tipo:
            tipo["required"] = list(tipo["properties"])
    for tipo in front["$defs"].values():
        if "type" in tipo.get("properties", {}):
            tipo["required"] = ["type", *tipo["required"]]
    for tipo in [*servidor["$defs"].values(), *front["$defs"].values()]:
        for campo in tipo.get("properties", {}).values():
            campo.pop("title", None)  # senao cada campo vira um tipo no TypeScript: Seat1, Seat2
    return {
        "servidor.schema.json": {"title": "ServerMessage", **servidor},
        "front.schema.json": {"title": "ClientMessage", **front},
    }


if __name__ == "__main__":
    for nome, schema in schemas().items():
        texto = json.dumps(schema, indent=2, ensure_ascii=False) + "\n"
        (PASTA / nome).write_text(texto, encoding="utf-8")
        print(nome, "com", len(schema["oneOf"]), "mensagens")
