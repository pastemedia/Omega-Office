Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "Omega Office"
OutFile "release\OmegaOffice-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Omega Office"
RequestExecutionLevel user
SetCompressor zlib
!define MUI_ICON "public\icons\Office.ico"
!define MUI_UNICON "public\icons\Office.ico"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OmegaOffice"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Omega Office requires 64-bit Windows."
    Abort
  ${EndIf}
FunctionEnd
Section
  SetOutPath "$INSTDIR"
  File /r "release\win-unpacked\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Omega Office.lnk" "$INSTDIR\Omega Office.exe"
  CreateShortcut "$DESKTOP\Omega Office.lnk" "$INSTDIR\Omega Office.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Omega Office"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "0.117.0"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Omega Office.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  DeleteRegKey HKCU "${KEY}"
  Delete "$SMPROGRAMS\Omega Office.lnk"
  Delete "$DESKTOP\Omega Office.lnk"
  !include "release\remove-files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
