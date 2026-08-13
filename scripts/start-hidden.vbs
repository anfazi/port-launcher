' Runs launcher.bat (in the repo root, one level up from this script)
' silently in the background - no visible CMD window. This is the target
' of the pinned taskbar/desktop shortcut, because Windows only allows
' pinning shortcuts whose target is a real .exe (wscript.exe qualifies;
' launcher.bat by itself does not).

Dim fso, scriptDir, appRoot, shell
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
appRoot = fso.GetParentFolderName(scriptDir)

Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = appRoot

' 0 = hidden window, False = don't wait for it to finish
shell.Run """" & appRoot & "\launcher.bat""", 0, False
