Option Explicit

Sub Main()
    Dim jobs As Range, copies As Range, status As Range
    Dim matchRow As Variant
    Range("A1").Value = "Job"
    Range("B1").Value = "Copies"
    Range("C1").Value = "Status"
    Range("A2:A5").Value = Application.Transpose(Array("Books", "Cards", "Books", "Books"))
    Range("B2:B5").Value = Application.Transpose(Array(350, 200, 150, 100))
    Range("C2:C5").Value = Application.Transpose(Array("Printed", "Printed", "Held", "Printed"))
    Set jobs = Range("A2:A5")
    Set copies = Range("B2:B5")
    Set status = Range("C2:C5")

    Range("E1").Value = "Printed books"
    Range("F1").Value = WorksheetFunction.SumIfs(copies, jobs, "Books", status, "Printed")
    Range("E2").Value = "Printed jobs"
    Range("F2").Value = Application.WorksheetFunction.CountIf(status, "Printed")
    Range("E3").Value = "First card run"
    Range("F3").Value = WorksheetFunction.VLookup("Cards", Range("A2:B5"), 2, False)
    Range("E4").Value = "Average printed"
    Range("F4").Value = WorksheetFunction.Round(WorksheetFunction.AverageIf(status, "Printed", copies), 2)
    Range("E5").Value = "First held job"
    matchRow = Application.Match("Held", status, 0)
    If IsError(matchRow) Then
        Range("F5").Value = "None"
    Else
        Range("F5").Value = WorksheetFunction.Index(jobs, matchRow, 1)
    End If
    Range("A1:C1").Font.Bold = True
End Sub
