Option Explicit

Sub Main()
    Dim jobs As Range, hit As Range, firstAddress As String, count As Long
    Set jobs = Range("N2:N50")
    Set hit = jobs.Find(What:="PR-*", LookIn:=xlValues, LookAt:=xlWhole, _
                        SearchOrder:=xlByRows, SearchDirection:=xlNext, MatchCase:=False)
    If Not hit Is Nothing Then
        firstAddress = hit.Address
        Do
            count = count + 1
            Set hit = jobs.FindNext(After:=hit)
            If hit Is Nothing Then Exit Do
        Loop Until hit.Address = firstAddress
    End If
    Range("O1").Value = "Press jobs"
    Range("O2").Value = count
End Sub
