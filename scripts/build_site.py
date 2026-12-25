"""Build an entirely static, local-first RhythmDNA site for HTTPS hosting."""
import argparse
import shutil
from pathlib import Path
from build_shell import shell


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New or empty artifact directory')
    args = parser.parse_args()
    source = Path(__file__).resolve().parents[1] / 'web'
    output = args.output.resolve()
    if output == source or source in output.parents or (output.exists() and any(output.iterdir())):
        parser.error('Choose a new or empty output directory outside web.')
    output.mkdir(parents=True, exist_ok=True)
    (output / 'src').mkdir()
    for name in ('icon.svg', 'manifest.webmanifest', 'sw.js'):
        shutil.copyfile(source / name, output / name)
    # The generated index embeds all core JS/CSS; only the optional worklet
    # and its DSP dependency need separate source modules.
    for name in ('worklet.mjs', 'dsp.mjs'):
        shutil.copyfile(source / 'src' / name, output / 'src' / name)
    (output / 'index.html').write_bytes(shell(source))
    (output / '.nojekyll').touch()
    print(f'Built {output / "index.html"} with local assets only.')


if __name__ == '__main__':
    main()
