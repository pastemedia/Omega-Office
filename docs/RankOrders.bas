Option Explicit

Sub Main()
    Dim jobs As Range
    Range("A1").Value = "Order"
    Range("B1").Value = "Stock"
    Range("C1").Value = "Copies"
    Range("D1").Value = "Sheets"
    Range("A1:D1").Font.Bold = True
    Range("A2:A7").Value = Application.Transpose(Array("Lily", "Iris", "Rose", "Lily", "Iris", "Elm"))
    Range("B2:B7").Value = Application.Transpose(Array("Silk", "Matt", "Matt", "Silk", "Silk", "Matt"))
    Range("C2:C7").Value = Application.Transpose(Array(150, 250, 100, 400, 300, 250))
    Range("D2").Formula = "=C2*2"
    Range("D2:D7").FillDown
    Set jobs = Range("A1:D7")
    With jobs
        .Sort Key1:=Range("B2"), Order1:=xlAscending, _
              Key2:=Range("C2"), Order2:=xlDescending, _
              Key3:=Range("A2"), Order3:=xlAscending, Header:=xlYes
        .RemoveDuplicates Columns:=Array(1, 2), Header:=xlYes
    End With
    Range("F1").Value = "Total copies"
    Range("F2").Value = WorksheetFunction.Sum(Range("C2:C7"))
End Sub
