Unicode True
!include "MUI2.nsh"

Name "안티그래비티 초짜 운전석"
OutFile "dist/Antigravity-Beginner-Setup-2.1.0.exe"
InstallDir "$LOCALAPPDATA\Programs\AntigravityBeginner"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "안티그래비티 초짜 운전석 2.1.0"

!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\AntigravityBeginner.exe"
!define MUI_FINISHPAGE_RUN_TEXT "지금 바로 초짜 운전석 열기"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"

Section "설치"
  SetOutPath "$INSTDIR"
  File /r "dist/win-unpacked/*.*"
  File "build/icon.ico"
  CreateShortcut "$DESKTOP\안티그래비티 초짜 운전석.lnk" "$INSTDIR\AntigravityBeginner.exe" "" "$INSTDIR\icon.ico" 0
  CreateDirectory "$SMPROGRAMS\안티그래비티 초짜 운전석"
  CreateShortcut "$SMPROGRAMS\안티그래비티 초짜 운전석\안티그래비티 초짜 운전석.lnk" "$INSTDIR\AntigravityBeginner.exe" "" "$INSTDIR\icon.ico" 0
  CreateShortcut "$SMPROGRAMS\안티그래비티 초짜 운전석\제거.lnk" "$INSTDIR\Uninstall.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AntigravityBeginner" "DisplayName" "안티그래비티 초짜 운전석"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AntigravityBeginner" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AntigravityBeginner" "DisplayVersion" "2.1.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AntigravityBeginner" "Publisher" "말랑이"
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\안티그래비티 초짜 운전석.lnk"
  RMDir /r "$SMPROGRAMS\안티그래비티 초짜 운전석"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AntigravityBeginner"
SectionEnd
