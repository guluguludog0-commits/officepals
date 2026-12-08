"""Maintain OfficePals' two installer assets and public README links on GitHub."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys


VERSION = r"(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}"
SUFFIXES = ("arm64.dmg", "windows-x64-hidpi-custom-setup.exe")
LABELS = ("Mac Apple Silicon", "Windows x64")


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def version_of(tag):
    require(re.fullmatch("v" + VERSION, tag), f"Expected a stable release tag, got {tag!r}")
    return tag[1:]


def names_for(tag):
    return [f"officepals-{version_of(tag)}-{suffix}" for suffix in SUFFIXES]


def assets_of(release, names):
    assets = release["assets"]
    require(sorted(a["name"] for a in assets) == sorted(names), "Expected exactly the two platform installers")
    for asset in assets:
        require(asset["state"] == "uploaded" and 0 < asset["size"] <= 512 * 1024**2
                and re.fullmatch(r"sha256:[0-9a-f]{64}", asset.get("digest") or ""),
                f"Incomplete installer: {asset['name']}")
    return {asset["name"]: asset["digest"] for asset in assets}


def updated_readme(text, repo, tag):
    version = version_of(tag)
    base = f"https://github.com/{repo}/releases/download/"
    for suffix, name in zip(SUFFIXES, names_for(tag)):
        pattern = re.escape(base) + rf"v{VERSION}/officepals-{VERSION}-" + re.escape(suffix) + r"(?=\))"
        text, count = re.subn(pattern, f"{base}{tag}/{name}", text)
        require(count > 0, f"Missing README link for {suffix}")
    text, count = re.subn(rf"^Download {VERSION} / 下载安装包", f"Download {version} / 下载安装包",
                          text, flags=re.MULTILINE)
    require(count == 1, "Missing or ambiguous README download heading")
    return text


def release_for(tag):
    # Listing with a write token also returns unpublished drafts without a Git tag.
    pages = json.loads(run("gh", "api", "--paginate", "--slurp", "repos/{owner}/{repo}/releases?per_page=100"))
    matches = [item for page in pages for item in page if item["tag_name"] == tag]
    require(len(matches) <= 1, f"Multiple releases named {tag}")
    return matches[0] if matches else None


def check_newer(tag):
    latest = run("gh", "api", "repos/{owner}/{repo}/releases/latest", "--jq", ".tag_name")
    def numbers(value):
        return tuple(map(int, version_of(value).split(".")))
    require(numbers(tag) > numbers(latest), f"{tag} must be newer than {latest}")


def check_source(tag, sha):
    require(re.fullmatch("[0-9a-f]{40}", sha), "Draft must target the exact build commit")
    run("git", "merge-base", "--is-ancestor", sha, "origin/main")
    require(json.loads(run("git", "show", f"{sha}:package.json"))["version"] == version_of(tag),
            "Tag does not match the version in the build commit")
    if run("git", "tag", "--list", tag):
        require(run("git", "rev-list", "-1", tag) == sha, "Existing tag points to another commit")


def draft():
    tag = "v" + json.loads(Path("package.json").read_text())["version"]
    names = names_for(tag)
    directory = Path("installers")
    require(sorted(p.name for p in directory.iterdir()) == sorted(names), "Unexpected installer set")
    digests = {}
    for name in names:
        path = directory / name
        require(0 < path.stat().st_size <= 512 * 1024**2, f"Unexpected installer size: {name}")
        digests[name] = "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()
        print(name, digests[name], flush=True)
    if os.environ["BUILD_ONLY"] == "true":
        return
    sha = os.environ["GITHUB_SHA"]
    check_source(tag, sha)
    check_newer(tag)
    release = release_for(tag)
    files = [f"{directory / name}#{label}" for name, label in zip(names, LABELS)]
    if release:
        require(release["draft"] and release["target_commitish"] == sha, "Existing release has a different build or is public")
        require(all(a["name"] in names for a in release["assets"]), "Unexpected asset in existing draft")
        run("gh", "release", "upload", tag, *files, "--clobber")
    else:
        run("gh", "release", "create", tag, *files, "--draft", "--target", sha, "--title",
            f"OfficePals {tag}", "--generate-notes")
    release = release_for(tag)
    require(release and release["draft"] and assets_of(release, names) == digests, "Draft asset verification failed")
    print(f"Draft ready: {release['html_url']}")


def publish():
    tag = os.environ["RELEASE_TAG"]
    names = names_for(tag)
    release = release_for(tag)
    require(release and not release["prerelease"], f"Stable release {tag} was not found")
    assets_of(release, names)
    readme = Path("README.md")
    updated = updated_readme(readme.read_text(), os.environ["GITHUB_REPOSITORY"], tag)
    if release["draft"]:
        check_newer(tag)
        check_source(tag, release["target_commitish"])
        run("gh", "api", "-X", "PATCH", f"repos/{{owner}}/{{repo}}/releases/{release['id']}",
            "-f", f"tag_name={tag}", "-f", f"target_commitish={release['target_commitish']}",
            "-F", "draft=false", "-f", "make_latest=true")
    # Also permits retrying a README push after a successful publication.
    latest = json.loads(run("gh", "api", "repos/{owner}/{repo}/releases/latest"))
    require(latest["id"] == release["id"] and latest["tag_name"] == tag and not latest["draft"],
            "Approved release is not the public latest release")
    assets_of(latest, names)
    readme.write_text(updated)
    print(f"Published installers: {latest['html_url']}")


if __name__ == "__main__":
    {"draft": draft, "publish": publish}[sys.argv[1]]()
