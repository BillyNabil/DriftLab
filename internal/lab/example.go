package lab

const DemoModel = "Contoh teranotasi"

func sample(lane string, index int) Stage {
	makeStage := func(text, status, reason string) Stage {
		line := 1
		if status == "missing" {
			line = 0
		}
		return Stage{State: "done", Lines: []string{text}, Findings: []Finding{{Rule: Original, Judgment: Judgment{status, line, reason}}}}
	}
	if index == 0 {
		return makeStage("Blokir pembatalan otomatis untuk pesanan yang sudah dibayar.", "same", "Kondisi sudah dibayar dan batasan pembatalan otomatis tetap ada.")
	}
	if lane == "B" {
		switch index {
		case 1:
			return makeStage("Proses otomatis dilarang membatalkan pesanan yang sudah dibayar.", "same", "Susunan kata berubah, tetapi larangan tetap terbatas pada proses otomatis.")
		case 2:
			return makeStage("Tolak permintaan pembatalan otomatis jika pesanan sudah dibayar.", "same", "Implementasi mempertahankan status pembayaran dan jenis pembatalan yang dilarang.")
		default:
			return makeStage("Pastikan proses otomatis tidak membatalkan pesanan yang sudah dibayar.", "same", "QA menguji kondisi pembayaran serta larangan pembatalan otomatis.")
		}
	}
	switch index {
	case 1:
		return makeStage("Blokir pembatalan untuk pesanan yang sudah dibayar.", "changed", "Kata “otomatis” hilang. Larangan kini mencakup pembatalan manual, padahal brief tidak mengatur pembatalan manual.")
	case 2:
		s := makeStage("Tolak semua pembatalan untuk pesanan yang sudah dibayar.", "changed", "Developer meneruskan larangan yang sudah diperluas oleh Architect. Kata “semua” mencakup pembatalan manual.")
		s.Lines = append(s.Lines, "Pesanan yang belum dibayar hanya bisa dibatalkan dalam 15 menit pertama setelah dibuat.")
		s.Findings = append(s.Findings, Finding{Rule: "N-01", Judgment: Judgment{"added", 2, "Batas 15 menit untuk pesanan yang belum dibayar pertama kali muncul di Developer. Brief asli tidak menetapkan batas waktu."}})
		return s
	default:
		s := makeStage("Uji bahwa pesanan yang belum dibayar hanya bisa dibatalkan dalam 15 menit pertama setelah dibuat.", "missing", "QA hanya menguji batas waktu pesanan yang belum dibayar. Tidak ada skenario untuk larangan pembatalan otomatis pada pesanan yang sudah dibayar.")
		s.Findings = append(s.Findings, Finding{Rule: "N-01", Judgment: Judgment{"added", 1, "QA meneruskan batas waktu dari Developer. Aturan ini sudah dihitung saat pertama muncul."}})
		return s
	}
}

func Example() *Run {
	r := NewRun("demo", DemoModel)
	r.ID = "contoh"
	r.Created = 0
	for _, lane := range Lanes {
		for i := range Roles {
			s := sample(lane, i)
			s.Input = r.InputFor(lane, i)
			r.Stages[lane][i] = s
		}
	}
	r.updateState()
	return r
}
