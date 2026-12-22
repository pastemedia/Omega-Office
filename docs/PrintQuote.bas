Option Explicit

Sub Main()
    Dim total As Double
    total = PrintCost(250, , 25)
    AddCharges total, 20, 15, 5
    Call WriteQuote(amount:=total, job:="Flyers")
End Sub

Private Function PrintCost(ByVal copies As Long, _
    Optional ByVal rate As Double = 2, _
    Optional ByVal discount As Variant) As Double
    If IsMissing(discount) Then discount = 0
    PrintCost = copies * rate - discount
End Function

Private Sub AddCharges(ByRef subtotal As Double, ParamArray charges() As Variant)
    Dim i As Long
    For i = LBound(charges) To UBound(charges)
        subtotal = subtotal + charges(i)
    Next i
End Sub

Private Sub WriteQuote(ByVal job As String, ByVal amount As Double, _
    Optional ByVal heading As String = "Print quote")
    Range("O4").Value = heading
    Range("O5").Value = job
    Range("O6").Value = amount
    Range("O7").Value = PrintCost(rate:=3, copies:=100)
End Sub
