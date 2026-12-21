Option Explicit
Option Compare Text

Sub Main()
    Dim jobs As Variant, press As Variant
    Dim job As Variant, count As Long
    jobs = Split("PR-104|Bind-201|pr-105|Ship-110|PR-hold", "|")
    press = Filter(jobs, "pr-")
    count = 0
    For Each job In press
        If job Like "PR-###" Then count = count + 1
    Next job
    Range("N2").Value = Join(press, ", ")
    Range("N3").Value = count
    Range("N4").Value = Replace(press(2), "hold", "review")
End Sub
