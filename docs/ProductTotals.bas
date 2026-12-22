Option Explicit

Sub Main()
    Dim totals As Object
    Set totals = CreateObject("Scripting.Dictionary")
    totals.CompareMode = vbTextCompare
    Call RecordOrder(totals, "Cards", 120)
    Call RecordOrder(totals, "Posters", 250)
    Call RecordOrder(totals, "CARDS", 80)
    Dim product As Variant, row As Long
    row = 17
    For Each product In totals.Keys
        Cells(row, 15).Value = product
        Cells(row + 1, 15).Value = totals(product)
        row = row + 2
    Next product
    Range("O21").Value = totals.Count
End Sub

Private Sub RecordOrder(ByVal orders As Object, ByVal product As String, ByVal copies As Long)
    If Not orders.Exists(product) Then orders.Add product, 0
    orders(product) = orders(product) + copies
End Sub
