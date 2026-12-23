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
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "1.5.1"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Omega Office.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  ; Register Omega Office in Windows "Open with" right-click menu (per-user HKCU, keeps existing defaults)
  WriteRegStr HKCU "Software\Classes\Applications\Omega Office.exe" "FriendlyAppName" "Omega Office"
  WriteRegStr HKCU "Software\Classes\Applications\Omega Office.exe\DefaultIcon" "" "$INSTDIR\Omega Office.exe,0"
  WriteRegStr HKCU "Software\Classes\Applications\Omega Office.exe\shell\open\command" "" '"$INSTDIR\Omega Office.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\OmegaOffice.Document" "" "Omega Office Document"
  WriteRegStr HKCU "Software\Classes\OmegaOffice.Document\DefaultIcon" "" "$INSTDIR\Omega Office.exe,0"
  WriteRegStr HKCU "Software\Classes\OmegaOffice.Document\shell\open\command" "" '"$INSTDIR\Omega Office.exe" "%1"'
  !macro REG_EXT ext
    WriteRegStr HKCU "Software\Classes\Applications\Omega Office.exe\SupportedTypes" "${ext}" ""
    WriteRegStr HKCU "Software\Classes\${ext}\OpenWithProgids" "OmegaOffice.Document" ""
  !macroend
  !insertmacro REG_EXT ".docx"
  !insertmacro REG_EXT ".docm"
  !insertmacro REG_EXT ".odt"
  !insertmacro REG_EXT ".rtf"
  !insertmacro REG_EXT ".xlsx"
  !insertmacro REG_EXT ".xlsm"
  !insertmacro REG_EXT ".ods"
  !insertmacro REG_EXT ".csv"
  !insertmacro REG_EXT ".pptx"
  !insertmacro REG_EXT ".pptm"
  !insertmacro REG_EXT ".omega"
  !insertmacro REG_EXT ".omegabackup"
  WriteRegStr HKCU "Software\Classes\.omega" "" "OmegaOffice.Document"
  WriteRegStr HKCU "Software\Classes\.omegabackup" "" "OmegaOffice.Document"
SectionEnd
Section "Uninstall"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\Classes\Applications\Omega Office.exe"
  DeleteRegKey HKCU "Software\Classes\OmegaOffice.Document"
  !macro UNREG_EXT ext
    DeleteRegValue HKCU "Software\Classes\${ext}\OpenWithProgids" "OmegaOffice.Document"
  !macroend
  !insertmacro UNREG_EXT ".docx"
  !insertmacro UNREG_EXT ".docm"
  !insertmacro UNREG_EXT ".odt"
  !insertmacro UNREG_EXT ".rtf"
  !insertmacro UNREG_EXT ".xlsx"
  !insertmacro UNREG_EXT ".xlsm"
  !insertmacro UNREG_EXT ".ods"
  !insertmacro UNREG_EXT ".csv"
  !insertmacro UNREG_EXT ".pptx"
  !insertmacro UNREG_EXT ".pptm"
  !insertmacro UNREG_EXT ".omega"
  !insertmacro UNREG_EXT ".omegabackup"
  Delete "$SMPROGRAMS\Omega Office.lnk"
  Delete "$DESKTOP\Omega Office.lnk"
  !include "release\remove-files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
