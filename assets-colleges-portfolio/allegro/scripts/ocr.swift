// OCR obrazów przez Apple Vision (tryb accurate).
// Kompilacja (robi to allegro.mjs przy check --ocr): swiftc -O scripts/ocr.swift -o .bin/ocr
// Użycie: .bin/ocr plik1.jpg [plik2.png ...]
// Wynik: jedna linia JSON na plik: {"file": "...", "lines": [{"text": "...", "confidence": 0.98}], "error": null}

import Foundation
import ImageIO
import Vision

struct Line: Codable {
    let text: String
    let confidence: Float
}

struct Result: Codable {
    let file: String
    let lines: [Line]
    let error: String?
}

func preferredLanguages(_ request: VNRecognizeTextRequest) -> [String] {
    let wanted = ["pl-PL", "en-US"]
    guard let supported = try? request.supportedRecognitionLanguages() else { return ["en-US"] }
    let picked = wanted.filter { supported.contains($0) }
    return picked.isEmpty ? ["en-US"] : picked
}

func recognize(_ path: String) -> Result {
    let url = URL(fileURLWithPath: path)
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
        return Result(file: path, lines: [], error: "nie można odczytać obrazu")
    }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = preferredLanguages(request)
    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    do {
        try handler.perform([request])
    } catch {
        return Result(file: path, lines: [], error: "\(error)")
    }
    let observations = request.results ?? []
    // Kolejność czytania: od góry do dołu (Vision ma oś Y od dołu), potem od lewej.
    let sorted = observations.sorted {
        let a = $0.boundingBox, b = $1.boundingBox
        if abs(a.midY - b.midY) > 0.01 { return a.midY > b.midY }
        return a.minX < b.minX
    }
    let lines = sorted.compactMap { obs -> Line? in
        guard let top = obs.topCandidates(1).first else { return nil }
        return Line(text: top.string, confidence: top.confidence)
    }
    return Result(file: path, lines: lines, error: nil)
}

let encoder = JSONEncoder()
for path in CommandLine.arguments.dropFirst() {
    let result = recognize(path)
    if let data = try? encoder.encode(result), let text = String(data: data, encoding: .utf8) {
        print(text)
    }
}
