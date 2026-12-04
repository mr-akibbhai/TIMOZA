; Assisted installer option. Silent installations retain electron-builder defaults.
!ifndef BUILD_UNINSTALLER
!include nsDialogs.nsh
Var TimozaShortcutCheckbox
Var TimozaShortcutChoice

!macro customPageAfterChangeDir
  Page custom TimozaShortcutPage TimozaShortcutPageLeave

Function TimozaShortcutPage
  !insertmacro MUI_HEADER_TEXT "Shortcut options" "Choose how to open Timoza Desktop."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateCheckbox} 0 12u 100% 14u "Create a desktop shortcut"
  Pop $TimozaShortcutCheckbox
  ${NSD_SetState} $TimozaShortcutCheckbox ${BST_CHECKED}
  nsDialogs::Show
FunctionEnd

Function TimozaShortcutPageLeave
  ${NSD_GetState} $TimozaShortcutCheckbox $TimozaShortcutChoice
FunctionEnd

!macroend

!macro customInstall
  ${If} $TimozaShortcutChoice == ${BST_UNCHECKED}
    ; This is the installer's own computed application shortcut, never app data.
    Delete "$newDesktopLink"
  ${EndIf}

  ; Reuse Electron's one per-user login entry. Refresh an existing entry on
  ; upgrade and leave an existing profile's opt-out for the application to read.
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
  ${If} $0 == ""
    IfFileExists "$APPDATA\${PRODUCT_NAME}\widget.json" timoza_startup_done
    !ifdef APP_PACKAGE_NAME
      IfFileExists "$APPDATA\${APP_PACKAGE_NAME}\widget.json" timoza_startup_done
    !endif
  ${EndIf}
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}" '"$appExe" --startup-sticky'
timoza_startup_done:
!macroend
!endif

!macro customUnInstall
  ${IfNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
  ${EndIf}
!macroend
