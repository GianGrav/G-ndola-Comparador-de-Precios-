"""Punto de entrada de la ingesta. La lógica real llega en la etapa 1."""

import argparse

from gondola_ingest import __version__


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="gondola-ingest")
    parser.add_argument("--version", action="version", version=__version__)
    parser.parse_args(argv)
    print("gondola-ingest: nada que hacer todavía (etapa 0)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
