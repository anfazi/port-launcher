' Runs launcher.bat silently in the background (no visible CMD window).
' This file is meant to be the target of a pinned taskbar/desktop shortcut,
' because Windows only allows pinning shortcuts whose target is a real .exe
' (wscript.exe qualifies; launcher.bat by itself does not).

Dim fso, scriptDir, shell
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = scriptDir

' 0 = hidden window, False = don't wait for it to finish
shell.Run """" & scriptDir & "\launcher.bat""", 0, False
