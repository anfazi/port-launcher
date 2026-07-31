' Run this file ONCE (double-click it) to create a "Command Toggle Runner"
' shortcut on your Desktop. That shortcut can then be pinned to the
' Windows taskbar (right-click it -> Pin to taskbar), because its target
' is wscript.exe (a real .exe) instead of a .bat file directly.

Dim fso, scriptDir, shell, shortcut, desktopPath

Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

Set shell = CreateObject("WScript.Shell")
desktopPath = shell.SpecialFolders("Desktop")

Set shortcut = shell.CreateShortcut(desktopPath & "\Command Toggle Runner.lnk")
shortcut.TargetPath = "wscript.exe"
shortcut.Arguments = """" & scriptDir & "\start-hidden.vbs"""
shortcut.WorkingDirectory = scriptDir
shortcut.Description = "Command Toggle Runner - manage & run project commands"
' Use a generic "gear/app" icon bundled with Windows itself (shell32.dll icon 137)
shortcut.IconLocation = "%SystemRoot%\System32\shell32.dll,137"
shortcut.Save

MsgBox "Shortcut created on your Desktop: 'Command Toggle Runner'." & vbCrLf & vbCrLf & _
       "Next step: right-click it and choose 'Pin to taskbar' " & _
       "(or drag it onto the taskbar).", vbInformation, "Done"
