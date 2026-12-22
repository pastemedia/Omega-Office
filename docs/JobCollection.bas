Option Explicit

Sub Main()
    Dim jobs As New Collection
    Dim job As Variant, row As Long
    With jobs
        .Add "Booklets", "books"
        .Add "Labels", "labels"
        .Add "Rush cards", "cards", Before:="books"
        .Add "Proof", "proof", After:="books"
        .Remove "labels"
    End With
    Range("O9").Value = "Print queue"
    row = 10
    For Each job In jobs
        Cells(row, 15).Value = job
        row = row + 1
    Next job
    Range("O13").Value = jobs.Count
    Range("O14").Value = PriorityJob(jobs)
End Sub

Private Function PriorityJob(ByVal queue As Collection) As String
    PriorityJob = queue.Item("cards")
End Function
