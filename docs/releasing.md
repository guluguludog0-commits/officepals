# 发布 OfficePals

1. 在 main 上准备好本次要发布的代码，将 `package.json` 的 `version` 更新为新的正式版本号（例如 `0.12.0`）。README 保留当前公开版本的下载链接。
2. 在 [Build release draft](https://github.com/guluguludog0-commits/officepals/actions/workflows/release-draft.yml) 里点 **Run workflow**，选择 **main**。GitHub 会从同一次提交打包，在 Mac 上校验磁盘映像，在 Windows 上验证安装、自选目录、快捷方式和卸载。成功后，[Releases](https://github.com/guluguludog0-commits/officepals/releases) 会出现含一个 Apple Silicon DMG 和一个 Windows x64 EXE 的草稿。仅测试流程时可勾选「仅试跑构建和安装验证」。
3. 在 Releases 中检查草稿的版本、两个文件和发布说明。确认后，进入 [Publish approved release and update README](https://github.com/guluguludog0-commits/officepals/actions/workflows/release-publish.yml)，点 **Run workflow**，选择 **main**，输入完整草稿版本号（例如 `v0.12.0`）并运行。GitHub 会公开草稿中的原文件，将该版本设为最新版，再更新 main 上中英文 README 的下载链接。
4. 如果版本已经公开，但 README 提交失败，可以在 main 上用同一版本号重新运行第 3 步。
