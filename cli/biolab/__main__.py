"""
biolab - command-line tool for BioLab learning modules.

    biolab new <dir> --id ID --title TITLE      create a module skeleton
    biolab validate <dir|zip> [--json]          check a package
    biolab preview <dir>                        run it in a local host stand-in
    biolab pack <dir> [-o out.zip]              build an installable archive
    biolab deploy <dir|zip> [--course N]        install it into the Docker Moodle
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import __version__
from .deploy import DeployError, DeployTarget, deploy
from .generators import GENERATORS, ModuleSpec, generate_with_repair
from .pack import pack
from .package import ValidationResult, validate_package
from .preview import serve


def print_result(result: ValidationResult, as_json: bool) -> None:
    if as_json:
        print(json.dumps(result.to_dict(), indent=2, ensure_ascii=False))
        return
    for issue in result.errors + result.warnings:
        location = f"{issue.file}:" if issue.file else ""
        print(f"  {issue.severity.upper():7} {issue.code:22} {location}{issue.path}  {issue.message}")
    manifest = result.manifest or {}
    label = f"{manifest.get('id', '?')} {manifest.get('version', '')}".strip()
    status = "valid" if result.valid else f"INVALID ({len(result.errors)} error(s))"
    print(f"{label}: {status}, {len(result.warnings)} warning(s)")


def cmd_new(args) -> int:
    target = Path(args.directory)
    if target.exists() and any(target.iterdir()):
        print(f"{target} already exists and is not empty", file=sys.stderr)
        return 2
    module_id = args.id or target.name
    spec = ModuleSpec(id=module_id, title=args.title or module_id.replace("-", " ").capitalize(),
                      description=args.description or "", language=args.language,
                      authors=args.author or [], max_score=None if args.no_grading else args.max_score,
                      prompt=args.prompt or "")
    generator = GENERATORS[args.generator]()
    try:
        report = generate_with_repair(generator, spec, target)
    except NotImplementedError as error:
        print(str(error), file=sys.stderr)
        return 2
    print_result(report.result, as_json=False)
    print(f"Created {target} with the '{generator.name}' generator in {report.rounds} round(s).")
    return 0 if report.result.valid else 1


def cmd_validate(args) -> int:
    result = validate_package(Path(args.package))
    print_result(result, args.json)
    return 0 if result.valid else 1


def cmd_pack(args) -> int:
    output, result = pack(Path(args.directory), Path(args.dist), Path(args.output) if args.output else None)
    print_result(result, as_json=False)
    if output is None:
        return 1
    print(f"Packed {output}")
    return 0


def cmd_preview(args) -> int:
    serve(Path(args.directory), port=args.port, open_browser=not args.no_browser)
    return 0


def cmd_deploy(args) -> int:
    target = DeployTarget(container=args.container, moodle_path=args.moodle_path)
    try:
        report = deploy(Path(args.package), target, course=args.course, name=args.name, section=args.section)
    except (DeployError, FileNotFoundError) as error:
        print(str(error), file=sys.stderr)
        return 1
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="biolab", description="BioLab learning module tool")
    parser.add_argument("--version", action="version", version=f"biolab {__version__}")
    sub = parser.add_subparsers(dest="command", required=True)

    new = sub.add_parser("new", help="create a module skeleton")
    new.add_argument("directory")
    new.add_argument("--id", help="module id (default: directory name)")
    new.add_argument("--title")
    new.add_argument("--description")
    new.add_argument("--language", default="en")
    new.add_argument("--author", action="append")
    new.add_argument("--max-score", type=float, default=10)
    new.add_argument("--no-grading", action="store_true", help="module does not report scores")
    new.add_argument("--generator", choices=sorted(GENERATORS), default="template")
    new.add_argument("--prompt", help="free-text description (for model-based generators)")
    new.set_defaults(func=cmd_new)

    validate = sub.add_parser("validate", help="check a package directory or zip")
    validate.add_argument("package")
    validate.add_argument("--json", action="store_true", help="machine-readable output")
    validate.set_defaults(func=cmd_validate)

    pack_cmd = sub.add_parser("pack", help="build an installable zip")
    pack_cmd.add_argument("directory")
    pack_cmd.add_argument("-o", "--output")
    pack_cmd.add_argument("--dist", default="dist")
    pack_cmd.set_defaults(func=cmd_pack)

    preview = sub.add_parser("preview", help="open the module in a local host stand-in")
    preview.add_argument("directory")
    preview.add_argument("--port", type=int, default=8765)
    preview.add_argument("--no-browser", action="store_true")
    preview.set_defaults(func=cmd_preview)

    deploy_cmd = sub.add_parser("deploy", help="install into Moodle running in Docker")
    deploy_cmd.add_argument("package")
    deploy_cmd.add_argument("--course", type=int, help="also create an activity in this course id")
    deploy_cmd.add_argument("--section", type=int, default=0)
    deploy_cmd.add_argument("--name", help="activity name (default: module title)")
    deploy_cmd.add_argument("--container", default="biolab-moodle")
    deploy_cmd.add_argument("--moodle-path", default="/opt/bitnami/moodle")
    deploy_cmd.set_defaults(func=cmd_deploy)
    return parser


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
