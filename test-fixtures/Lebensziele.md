---
tags:
  - lebensziele
---

# Lebensziele (Test-Fixtures)

Künstliche Daten für die Plugin-Entwicklung. Keine echten Ziele, keine echten Termine.

Die Ansicht wird über den Command **Open Lebensziele Timeline** geöffnet. Dieser Testvault enthält absichtlich keinen `ob-timeline`-Codeblock.

## Erwartung

- Drei Ziele vom Typ `range` und eines vom Typ `point`.
- Ein Ziel hat eine Abhängigkeit, die einen Konflikt markieren muss.
- Ein erreichtes Ziel behält seinen ursprünglichen Zeitraum und zeigt `plan-ende`.
