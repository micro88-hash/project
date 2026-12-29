; While the daily reminder is on, the program starts with Windows (electron/reminder.ts). Removing the program ends that too.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.lolaspeak.desktop"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "com.lolaspeak.desktop"
  ${endIf}
!macroend
