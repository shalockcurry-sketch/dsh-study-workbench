Option Explicit
Dim fso, sh, dir, script, ps, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

dir = fso.GetParentFolderName(WScript.ScriptFullName)
script = dir & "\floating-board.ps1"

If Not fso.FileExists(script) Then
    MsgBox "floating-board.ps1 was not found.", 16, "DSH Floating Board"
    WScript.Quit 1
End If

ps = sh.ExpandEnvironmentStrings("%SystemRoot%") & "\System32\WindowsPowerShell\v1.0\powershell.exe"
sh.CurrentDirectory = dir
cmd = """" & ps & """ -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & script & """"
sh.Run cmd, 0, False
