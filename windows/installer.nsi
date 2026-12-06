Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "${CLEANUP}"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OfficePals"
!define LEGACY_DIR "$LOCALAPPDATA\Programs\OfficePals"
Var previousDir

Name "OfficePals"
OutFile "${OUTPUT}"
; .onInit replaces this initial suggestion; /D supplies an absolute path.
InstallDir ".\OfficePals"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
!define WEBVIEW_KEY "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "OfficePals"
VIAddVersionKey "FileDescription" "OfficePals for Windows"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "OfficePals contributors"
!define MUI_ICON "${STAGE}\resources\app\windows\officepals.ico"
!define MUI_UNICON "${MUI_ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\OfficePals.exe"

!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE CheckDestination
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"

LangString WrongArch ${LANG_ENGLISH} "OfficePals requires 64-bit Windows."
LangString WrongArch ${LANG_SIMPCHINESE} "OfficePals 需要 64 位 Windows。"
LangString CloseApp ${LANG_ENGLISH} "Quit OfficePals from the notification area, then run this installer again."
LangString CloseApp ${LANG_SIMPCHINESE} "请在系统托盘退出 OfficePals，然后重新运行安装程序。"
LangString HookError ${LANG_ENGLISH} "OfficePals could not remove its hooks. Check the Claude Code and Codex hook settings, then try again."
LangString HookError ${LANG_SIMPCHINESE} "无法移除 OfficePals hooks。请检查 Claude Code 和 Codex 的 hook 设置后重试。"

LangString InstallingWebView ${LANG_ENGLISH} "Installing Microsoft WebView2. This requires an internet connection."
LangString InstallingWebView ${LANG_SIMPCHINESE} "正在安装 Microsoft WebView2，需要联网。"
LangString WebViewError ${LANG_ENGLISH} "WebView2 could not be installed. Check your internet connection and run OfficePals Setup again."
LangString WebViewError ${LANG_SIMPCHINESE} "WebView2 未能安装。请检查网络连接，再运行 OfficePals 安装程序。"
LangString RuntimeError ${LANG_ENGLISH} "OfficePals requires .NET Framework 4.8 or later. Update Windows, then run Setup again."
LangString RuntimeError ${LANG_SIMPCHINESE} "OfficePals 需要 .NET Framework 4.8 或更新版本。请更新 Windows 后再运行安装程序。"

LangString FolderInUse ${LANG_ENGLISH} "Choose an empty folder or your existing OfficePals installation."
LangString FolderInUse ${LANG_SIMPCHINESE} "请选择空文件夹或已有的 OfficePals 安装目录。"
LangString RefreshError ${LANG_ENGLISH} "Setup could not update the hooks for the new folder. Close OfficePals and run setup again."
LangString RefreshError ${LANG_SIMPCHINESE} "未能将 hooks 更新到新目录。请关闭 OfficePals 后重新运行安装程序。"

Function DetectWebView
  SetRegView 32
  ReadRegStr $0 HKLM "${WEBVIEW_KEY}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "${WEBVIEW_KEY}" "pv"
  ${EndIf}
FunctionEnd

Function EnsureWebView
  Call DetectWebView
  ${If} $0 != ""
  ${AndIf} $0 != "0.0.0.0"
    Return
  ${EndIf}
  DetailPrint "$(InstallingWebView)"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=MicrosoftEdgeWebview2Setup.exe "${BOOTSTRAPPER}"
  ClearErrors
  ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $1
  ${IfNot} ${Errors}
    Call DetectWebView
    ${If} $0 != ""
    ${AndIf} $0 != "0.0.0.0"
      Return
    ${EndIf}
  ${EndIf}
  MessageBox MB_OK|MB_ICONSTOP "$(WebViewError)" /SD IDOK
  SetErrorLevel 1
  Abort
FunctionEnd

!macro EnsureClosed
  FindWindow $0 "" "OfficePals"
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(CloseApp)"
    Abort
  ${EndIf}
!macroend

Function SuggestDrive
  StrCpy $0 $WINDIR 3
  ${If} $9 != $0
    ${DriveSpace} "$9" "/D=F /S=M" $1
    ${If} $1 > 0
      StrCpy $INSTDIR "$9OfficePals"
      Push "StopGetDrives"
      Return
    ${EndIf}
  ${EndIf}
  Push ""
FunctionEnd

Function CheckDestination
  ${DirState} "$INSTDIR" $0
  ${If} $0 == 1
  ${AndIf} $INSTDIR != $previousDir
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(FolderInUse)" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
FunctionEnd

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "$(WrongArch)"
    Abort
  ${EndIf}
  SetRegView 32
  ReadRegDWORD $0 HKLM "Software\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  IntCmp $0 528040 hasFramework missingFramework hasFramework
  missingFramework:
    MessageBox MB_OK|MB_ICONSTOP "$(RuntimeError)" /SD IDOK
    SetErrorLevel 1
    Abort
  hasFramework:
  SetShellVarContext current
  ReadRegStr $previousDir HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${IfNot} ${FileExists} "$previousDir\OfficePals.exe"
    StrCpy $previousDir ""
  ${EndIf}
  ${If} $previousDir == ""
  ${AndIf} ${FileExists} "${LEGACY_DIR}\OfficePals.exe"
  ${AndIf} ${FileExists} "${LEGACY_DIR}\Uninstall.exe"
    StrCpy $previousDir "${LEGACY_DIR}"
  ${EndIf}
  ${If} $INSTDIR == ".\OfficePals"
    ${If} $previousDir != ""
      StrCpy $INSTDIR "$previousDir"
    ${Else}
      StrCpy $INSTDIR "${LEGACY_DIR}"
      ${GetDrives} "HDD" SuggestDrive
    ${EndIf}
  ${EndIf}
  !insertmacro EnsureClosed
FunctionEnd

Section "OfficePals"
  Call CheckDestination
  Call EnsureWebView
  ${If} $INSTDIR == $previousDir
  ${AndIf} ${FileExists} "$INSTDIR\resources\default_app.asar"
    RMDir /r "$INSTDIR\locales"
    Delete "$INSTDIR\chrome_100_percent.pak"
    Delete "$INSTDIR\chrome_200_percent.pak"
    Delete "$INSTDIR\d3dcompiler_47.dll"
    Delete "$INSTDIR\dxcompiler.dll"
    Delete "$INSTDIR\electron_wer.dll"
    Delete "$INSTDIR\ffmpeg.dll"
    Delete "$INSTDIR\icudtl.dat"
    Delete "$INSTDIR\LICENSE"
    Delete "$INSTDIR\LICENSES.chromium.html"
    Delete "$INSTDIR\resources.pak"
    Delete "$INSTDIR\snapshot_blob.bin"
    Delete "$INSTDIR\v8_context_snapshot.bin"
    Delete "$INSTDIR\version"
    Delete "$INSTDIR\vk_swiftshader.dll"
    Delete "$INSTDIR\vk_swiftshader_icd.json"
    Delete "$INSTDIR\vulkan-1.dll"
    Delete "$INSTDIR\resources\default_app.asar"
    Delete "$INSTDIR\resources\app\windows\main.cjs"
    Delete "$INSTDIR\resources\app\windows\preload.cjs"
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "${STAGE}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} $previousDir != ""
  ${AndIf} $previousDir != $INSTDIR
    ClearErrors
    ExecWait '"$INSTDIR\resources\node.exe" "$INSTDIR\resources\app\windows\backend.mjs" refresh' $0
    ${If} ${Errors}
    ${OrIf} $0 != 0
      ; Restore any hooks already refreshed before the failure.
      ExecWait '"$previousDir\resources\node.exe" "$previousDir\resources\app\windows\backend.mjs" refresh'
      SetOutPath "$TEMP"
      !insertmacro RemoveInstalledFiles "$INSTDIR"
      MessageBox MB_OK|MB_ICONSTOP "$(RefreshError)" /SD IDOK
      SetErrorLevel 1
      Abort
    ${EndIf}
  ${EndIf}
  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\OfficePals.lnk" "$INSTDIR\OfficePals.exe" "" "$INSTDIR\resources\app\windows\officepals.ico"
  CreateShortCut "$SMPROGRAMS\OfficePals.lnk" "$INSTDIR\OfficePals.exe" "" "$INSTDIR\resources\app\windows\officepals.ico"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "OfficePals"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\resources\app\windows\officepals.ico"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  ${If} $previousDir != ""
  ${AndIf} $previousDir != $INSTDIR
  ${AndIf} ${FileExists} "$previousDir\OfficePals.exe"
  ${AndIf} ${FileExists} "$previousDir\Uninstall.exe"
    !insertmacro RemoveInstalledFiles "$previousDir"
  ${EndIf}
  SetErrorLevel 0
SectionEnd

Function un.onInit
  SetShellVarContext current
  SetRegView 32
  ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $0 != $INSTDIR
    Abort
  ${EndIf}
  !insertmacro EnsureClosed
FunctionEnd

Section "Uninstall"
  ClearErrors
  ExecWait '$\"$INSTDIR\resources\node.exe$\" $\"$INSTDIR\resources\app\windows\backend.mjs$\" uninstall' $0
  ${If} ${Errors}
  ${OrIf} $0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(HookError)" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
  Delete "$DESKTOP\OfficePals.lnk"
  Delete "$SMPROGRAMS\OfficePals.lnk"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  SetOutPath "$TEMP"
  !insertmacro RemoveInstalledFiles "$INSTDIR"
SectionEnd
