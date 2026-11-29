; Extra installer steps, included by electron-builder (package.json → build.nsis.include).

; The project folder keeps a "Squawk AI" shortcut. If it's there, point it at the installed
; app, so it opens the copy that updates itself instead of an old unpacked build.
; Runs on every install and update; does nothing on PCs without that shortcut.
!macro customInstall
  IfFileExists "$PROFILE\Downloads\squawk-ai\Squawk AI.lnk" 0 +2
    CreateShortCut "$PROFILE\Downloads\squawk-ai\Squawk AI.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
!macroend
