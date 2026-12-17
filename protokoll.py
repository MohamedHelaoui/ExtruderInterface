"""Zeilenprotokoll mit Pruefsumme: <text>*HH"""
from functools import reduce


def _sum(b): return reduce(lambda a, c: a ^ c, b, 0)


def pack(s):
    b = s.encode("ascii", "replace")
    return b + b"*%02X\n" % _sum(b)


def unpack(l):
    """Text ohne Pruefsumme, oder None bei Uebertragungsfehler."""
    if isinstance(l, bytes): l = l.decode("ascii", "replace")
    s, stern, h = l.strip().rpartition("*")
    try: return s if stern and int(h, 16) == _sum(s.encode("ascii", "replace")) else None
    except ValueError: return None
