"""Genera un fixture ANONIMIZADO de la hoja de ingresos (el Excel real nunca se versiona).
Uso: python3 -I scripts/generar-fixture.py <ruta.xlsx> <salida.json>"""
import sys, json, re, datetime, openpyxl

RESERVADAS = {'REP', 'REPOSICION', 'REPOSICIÓN', 'SUS', 'SUSTITUCION', 'SUSTITUCIÓN', 'PROMOCION', 'PROMOCIÓN', 'NC', 'INC',
              'POR', 'CRECIMIENTO', 'NO', 'TUVO', 'REQUISICION', 'REQUISICIÓN', 'DE', 'A', 'MEC', 'B', '(PROMOCION)'}

def anonimiza_movimiento(t):
    if t is None: return None
    return ' '.join(p if p.upper() in RESERVADAS else 'PERSONA' for p in str(t).split())

def main(origen, salida):
    ws = openpyxl.load_workbook(origen).active
    nombres, reclutadores = {}, {}
    filas = []
    for i, r in enumerate(ws.iter_rows(min_row=2, values_only=True)):
        if i == 0:
            filas.append(['NOMBRE', 'BASE', 'AREA', 'EMPRESA', 'PUESTO', 'FECHA DE INGRESO', 'MES', 'SEMANA', 'SUELDO', 'RECLUTADOR', 'SUS|REP|NC'])
            continue
        if not r[0]: continue
        f = lambda v: v.strftime('%Y-%m-%d') if isinstance(v, (datetime.datetime, datetime.date)) else v
        n = nombres.setdefault(str(r[0]).strip().upper(), f'PERSONA {len(nombres) + 1:03d}')
        rec = reclutadores.setdefault(str(r[9]).strip(), f'RECLUTADOR {len(reclutadores) + 1:02d}') if r[9] else None
        filas.append([n, r[1], r[2], r[3], r[4], f(r[5]), r[6], r[7], f(r[8]), rec, anonimiza_movimiento(r[10])])
    json.dump(filas, open(salida, 'w'), ensure_ascii=False)
    print(len(filas) - 1, 'filas;', len(nombres), 'personas;', len(reclutadores), 'escrituras de reclutador')

main(sys.argv[1], sys.argv[2])
