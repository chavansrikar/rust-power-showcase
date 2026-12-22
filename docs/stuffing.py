#!/usr/bin/env python3
"""Stuffing Lab reference implementation — every scheme, encode + decode.

Modes:
  bit   HDLC bit stuffing: insert 0 after five consecutive 1s
  can   CAN bus bit stuffing: insert the opposite bit after five identical bits
  char  character stuffing: DLE STX ... DLE ETX with DLE doubled in data
  byte  PPP/HDLC byte stuffing: FLAG 0x7E, ESC 0x7D, escape 0x7E/0x7D/<0x20
  slip  SLIP byte stuffing: END 0xC0, ESC 0xDB, ESC_END 0xDC, ESC_ESC 0xDD
  cobs  Consistent Overhead Byte Stuffing (standard code byte 0x01..0xFF)

Run locally:
  python3 stuffing.py --test      # known vectors + round-trips
  python3 stuffing.py --bench     # local Python timing + checksums

This is the same algorithm the Rust/WASM and JavaScript versions run live in
the RustRush Stuffing Lab. Python is not executed inside the browser page.
"""

from __future__ import annotations

import sys
import time

DLE, STX, ETX = 0x10, 0x02, 0x03
PPP_FLAG, PPP_ESC = 0x7E, 0x7D
SLIP_END, SLIP_ESC, SLIP_ESC_END, SLIP_ESC_ESC = 0xC0, 0xDB, 0xDC, 0xDD
MODE_IDS = {"bit": 1, "can": 2, "char": 3, "byte": 4, "slip": 5, "cobs": 6}


def _check_bits(bits: str) -> str:
    if not isinstance(bits, str) or any(c not in "01" for c in bits):
        raise ValueError("bit modes expect a string made only of 0 and 1")
    return bits


def bit_stuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    run = 0
    for bit in bits:
        out.append(bit)
        if bit == "1":
            run += 1
            if run == 5:
                out.append("0")
                run = 0
        else:
            run = 0
    return "".join(out)


def bit_destuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    run = 0
    for bit in bits:
        if run == 5:
            if bit != "0":
                raise ValueError("expected stuffed 0 after five 1s")
            run = 0
            continue
        out.append(bit)
        if bit == "1":
            run += 1
        else:
            run = 0
    return "".join(out)


def can_stuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    last = None
    run = 0
    for bit in bits:
        out.append(bit)
        if bit == last:
            run += 1
        else:
            last = bit
            run = 1
        if run == 5:
            stuff = "1" if bit == "0" else "0"
            out.append(stuff)
            last = stuff
            run = 1
    return "".join(out)


def can_destuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    last = None
    run = 0
    for bit in bits:
        if run == 5:
            if bit == last:
                raise ValueError("invalid CAN stuff bit")
            last = bit
            run = 1
            continue
        out.append(bit)
        if bit == last:
            run += 1
        else:
            last = bit
            run = 1
    return "".join(out)


def char_stuff(data: bytes) -> bytes:
    out = bytearray([DLE, STX])
    for b in bytes(data):
        if b == DLE:
            out.append(DLE)
        out.append(b)
    out.extend((DLE, ETX))
    return bytes(out)


def char_destuff(data: bytes) -> bytes:
    src = bytes(data)
    if len(src) < 4 or src[0] != DLE or src[1] != STX:
        raise ValueError("missing DLE STX start delimiter")
    out = bytearray()
    i = 2
    while True:
        if i >= len(src):
            raise ValueError("missing DLE ETX end delimiter")
        b = src[i]
        i += 1
        if b == DLE:
            if i >= len(src):
                raise ValueError("truncated DLE escape")
            n = src[i]
            i += 1
            if n == ETX:
                if i != len(src):
                    raise ValueError("trailing bytes after DLE ETX")
                return bytes(out)
            if n == DLE:
                out.append(DLE)
            else:
                raise ValueError("invalid DLE escape sequence")
        else:
            out.append(b)


def byte_stuff(data: bytes) -> bytes:
    out = bytearray([PPP_FLAG])
    for b in bytes(data):
        if b in (PPP_FLAG, PPP_ESC) or b < 0x20:
            out.append(PPP_ESC)
            out.append(b ^ 0x20)
        else:
            out.append(b)
    out.append(PPP_FLAG)
    return bytes(out)


def byte_destuff(data: bytes) -> bytes:
    src = bytes(data)
    if len(src) < 2 or src[0] != PPP_FLAG:
        raise ValueError("missing opening FLAG 0x7E")
    out = bytearray()
    i = 1
    while True:
        if i >= len(src):
            raise ValueError("missing closing FLAG 0x7E")
        b = src[i]
        i += 1
        if b == PPP_FLAG:
            if i != len(src):
                raise ValueError("trailing bytes after closing FLAG")
            return bytes(out)
        if b == PPP_ESC:
            if i >= len(src):
                raise ValueError("truncated escape byte")
            n = src[i]
            i += 1
            orig = n ^ 0x20
            if not (orig in (PPP_FLAG, PPP_ESC) or orig < 0x20):
                raise ValueError("invalid escaped byte")
            out.append(orig)
        else:
            if b < 0x20:
                raise ValueError("unescaped control byte")
            out.append(b)


def slip_stuff(data: bytes) -> bytes:
    out = bytearray([SLIP_END])
    for b in bytes(data):
        if b == SLIP_END:
            out.extend((SLIP_ESC, SLIP_ESC_END))
        elif b == SLIP_ESC:
            out.extend((SLIP_ESC, SLIP_ESC_ESC))
        else:
            out.append(b)
    out.append(SLIP_END)
    return bytes(out)


def slip_destuff(data: bytes) -> bytes:
    src = bytes(data)
    if len(src) < 2 or src[0] != SLIP_END:
        raise ValueError("missing opening END 0xC0")
    out = bytearray()
    i = 1
    while True:
        if i >= len(src):
            raise ValueError("missing closing END 0xC0")
        b = src[i]
        i += 1
        if b == SLIP_END:
            if i != len(src):
                raise ValueError("trailing bytes after closing END")
            return bytes(out)
        if b == SLIP_ESC:
            if i >= len(src):
                raise ValueError("truncated SLIP escape")
            n = src[i]
            i += 1
            if n == SLIP_ESC_END:
                out.append(SLIP_END)
            elif n == SLIP_ESC_ESC:
                out.append(SLIP_ESC)
            else:
                raise ValueError("invalid SLIP escape")
        else:
            out.append(b)


def cobs_encode(data: bytes) -> bytes:
    src = bytes(data)
    out = bytearray([0])  # placeholder for first code byte
    code_idx = 0
    code = 1
    for b in src:
        if b == 0:
            out[code_idx] = code
            code_idx = len(out)
            out.append(0)
            code = 1
        else:
            out.append(b)
            code += 1
            if code == 0xFF:
                out[code_idx] = code
                code_idx = len(out)
                out.append(0)
                code = 1
    out[code_idx] = code
    return bytes(out)


def cobs_decode(data: bytes) -> bytes:
    src = bytes(data)
    out = bytearray()
    i = 0
    while i < len(src):
        c = src[i]
        i += 1
        if c == 0:
            raise ValueError("COBS encoded data must not contain 0x00")
        n = c - 1
        if i + n > len(src):
            raise ValueError("truncated COBS block")
        for _ in range(n):
            b = src[i]
            i += 1
            if b == 0:
                raise ValueError("COBS encoded data must not contain 0x00")
            out.append(b)
        # 0xFF is a full 254-byte block split, not an implicit zero boundary.
        if i < len(src) and c != 0xFF:
            out.append(0)
    return bytes(out)


ENCODERS = {
    "bit": bit_stuff,
    "can": can_stuff,
    "char": char_stuff,
    "byte": byte_stuff,
    "slip": slip_stuff,
    "cobs": cobs_encode,
}
DECODERS = {
    "bit": bit_destuff,
    "can": can_destuff,
    "char": char_destuff,
    "byte": byte_destuff,
    "slip": slip_destuff,
    "cobs": cobs_decode,
}


def stuff_encode(mode: str, data):
    return ENCODERS[mode](data)


def stuff_decode(mode: str, data):
    return DECODERS[mode](data)


def fnv1a32(data: bytes) -> int:
    h = 2166136261
    for b in bytes(data):
        h ^= b
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def _max_run(bits: str) -> int:
    best = run = 0
    prev = ""
    for bit in bits:
        run = run + 1 if bit == prev else 1
        prev = bit
        best = max(best, run)
    return best


def _test() -> None:
    assert bit_stuff("11111") == "111110"
    assert bit_stuff("111111") == "1111101"
    assert bit_stuff("111110111111") == "11111001111101"
    assert bit_destuff("111110111110") == "1111111111"
    for s in ("0", "1", "11111", "111110111111", "011111101111111111011111"):
        assert bit_destuff(bit_stuff(s)) == s

    assert can_stuff("00000") == "000001"
    assert can_stuff("111111") == "1111101"
    assert can_destuff("1111101") == "111111"
    for s in ("00000", "0000011111", "1111100000", "11111111111111111111"):
        enc = can_stuff(s)
        assert _max_run(enc) <= 5
        assert can_destuff(enc) == s

    assert char_stuff(b"A\x10B") == bytes([DLE, STX, 65, DLE, DLE, 66, DLE, ETX])
    assert char_destuff(bytes([DLE, STX, 65, DLE, DLE, 66, DLE, ETX])) == b"A\x10B"
    for s in (b"", b"plain", b"\x10", b"\x02\x03", b"\x10\x10end"):
        assert char_destuff(char_stuff(s)) == s

    assert byte_stuff(b"A~B") == bytes([0x7E, 65, 0x7D, 0x5E, 66, 0x7E])
    assert byte_stuff(b"\x0a") == bytes([0x7E, 0x7D, 0x2A, 0x7E])
    assert byte_destuff(bytes([0x7E, 0x7D, 0x5E, 0x7E])) == b"~"
    for s in (
        b"",
        b"Ferris ~ loves\nRust",
        bytes([0, 1, 0x1F, 0x20, 0x7E, 0x7D, 0xFF]),
    ):
        assert byte_destuff(byte_stuff(s)) == s

    assert slip_stuff(b"\xc0\xdbA") == bytes([0xC0, 0xDB, 0xDC, 0xDB, 0xDD, 65, 0xC0])
    assert slip_destuff(bytes([0xC0, 0xDB, 0xDC, 0xDB, 0xDD, 65, 0xC0])) == b"\xc0\xdbA"
    for s in (b"", b"plain", b"\xc0\xdb\xc0"):
        assert slip_destuff(slip_stuff(s)) == s

    assert cobs_encode(b"") == bytes([1])
    assert cobs_encode(b"\x00") == bytes([1, 1])
    assert cobs_encode(b"\x11\x22\x00\x33") == bytes([3, 0x11, 0x22, 2, 0x33])
    assert cobs_encode(b"\x11\x00") == bytes([2, 0x11, 1])
    assert cobs_decode(bytes([3, 0x11, 0x22, 2, 0x33])) == b"\x11\x22\x00\x33"
    n254 = bytes([0xAA]) * 254
    e254 = cobs_encode(n254)
    assert len(e254) == 256 and e254[0] == 0xFF and e254[255] == 1
    assert cobs_decode(e254) == n254
    n255 = bytes([0xAA]) * 255
    e255 = cobs_encode(n255)
    assert len(e255) == 257 and e255[255:] == bytes([2, 0xAA])
    assert cobs_decode(e255) == n255
    assert cobs_decode(cobs_encode(n254 + b"\x00")) == n254 + b"\x00"

    assert fnv1a32(b"Ferris loves Rust") == 1574676245

    samples = {
        "bit": ("11111011111100011111" * 200, False),
        "can": ("00000111110000011111" * 200, False),
        "char": (b"A\x10B\x02C\x03\x10" * 200, True),
        "byte": (b"Ferris ~ loves\nRust\x7d" * 200, True),
        "slip": (b"\xc0\xdbSLIP" * 200, True),
        "cobs": (b"\x11\x22\x00\x33" * 200, True),
    }
    for mode, (sample, _is_bytes) in samples.items():
        enc = stuff_encode(mode, sample)
        dec = stuff_decode(mode, enc)
        assert dec == sample, f"round-trip failed for {mode}"
    print("Stuffing Lab Python reference: ALL TESTS PASS")


def _bench(rounds: int = 24, length: int = 65536) -> None:
    bit_sample = "11111011111100011111"
    byte_sample = b"Ferris ~ loves \x10stuffing\n\x7e COBS\x00!"
    print(
        f"Python {sys.version.split()[0]} — encode+decode+FNV, {length} bytes x {rounds} rounds"
    )
    for mode in ("bit", "can", "char", "byte", "slip", "cobs"):
        if mode in ("bit", "can"):
            sample = (bit_sample * (length // len(bit_sample) + 1))[:length]
        else:
            sample = (byte_sample * (length // len(byte_sample) + 1))[:length]
        enc = stuff_encode(mode, sample)
        dec = stuff_decode(mode, enc)
        assert dec == sample
        t0 = time.perf_counter()
        h = 2166136261
        for _ in range(rounds):
            enc = stuff_encode(mode, sample)
            raw = enc.encode() if isinstance(enc, str) else enc
            for b in raw:
                h ^= b
                h = (h * 16777619) & 0xFFFFFFFF
            dec = stuff_decode(mode, enc)
            assert dec == sample
        ms = (time.perf_counter() - t0) * 1000.0
        raw_len = len(enc) if isinstance(enc, str) else len(enc)
        print(f"  {mode:4s}  {ms:8.2f} ms  checksum 0x{h:08X}  output {raw_len} bytes")


if __name__ == "__main__":
    if "--bench" in sys.argv:
        _bench()
    elif "--test" in sys.argv:
        _test()
    else:
        _test()
        print("Tip: python3 stuffing.py --bench")
