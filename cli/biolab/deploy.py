"""
Deploying a package into a Moodle site.

The package is copied into the Moodle container and installed with the host
plugin's command-line script mod/biolab/cli/deploy.php, which adds (or
upgrades) the module in the BioLab library and can also create an activity in
a course. The PHP script prints a JSON report that is returned here.
"""

from __future__ import annotations

import json
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

from .pack import pack


@dataclass
class DeployTarget:
    container: str = "biolab-moodle"
    moodle_path: str = "/opt/bitnami/moodle"
    php: str = "php"
    docker: str = "docker"


class DeployError(RuntimeError):
    pass


def _run(command: List[str]) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(command, capture_output=True, text=True, encoding="utf-8", check=False)
    except FileNotFoundError as error:
        raise DeployError(f"Command not found: {command[0]}") from error


def deploy(source: Path, target: DeployTarget, course: Optional[int] = None, name: Optional[str] = None,
           section: int = 0) -> dict:
    with tempfile.TemporaryDirectory() as tmp:
        if source.is_dir():
            archive, result = pack(source, Path(tmp))
            if archive is None:
                raise DeployError("Package is not valid:\n" + "\n".join(f"  {e.code}: {e.message}" for e in result.errors))
        else:
            archive = source

        remote = f"/tmp/biolab-deploy-{archive.name}"
        copied = _run([target.docker, "cp", str(archive), f"{target.container}:{remote}"])
        if copied.returncode != 0:
            raise DeployError(f"docker cp failed: {copied.stderr.strip()}")

        command = [target.docker, "exec", target.container, target.php,
                   f"{target.moodle_path}/mod/biolab/cli/deploy.php", f"--package={remote}"]
        if course is not None:
            command += [f"--course={course}", f"--section={section}"]
            if name:
                command.append(f"--name={name}")
        executed = _run(command)
        _run([target.docker, "exec", target.container, "rm", "-f", remote])

    output = executed.stdout.strip().splitlines()
    try:
        report = json.loads(output[-1]) if output else {}
    except json.JSONDecodeError:
        report = {}
    if executed.returncode != 0 or not report.get("success"):
        detail = report.get("error") or executed.stderr.strip() or executed.stdout.strip()
        raise DeployError(f"Installation in Moodle failed: {detail}")
    return report
