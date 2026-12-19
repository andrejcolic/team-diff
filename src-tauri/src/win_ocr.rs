use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use windows::core::HSTRING;
use windows::Globalization::Language;
use windows::Graphics::Imaging::{BitmapDecoder, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream};

use crate::ocr_parser::OcrLineData;

pub struct WinOcrOutput {
    pub text: String,
    pub lines: Vec<OcrLineData>,
}

fn decode_data_url(data_url: &str) -> Result<Vec<u8>, String> {
    let b64 = match data_url.split_once("base64,") {
        Some((_, rest)) => rest,
        None => data_url,
    };
    STANDARD
        .decode(b64.trim())
        .map_err(|e| format!("Invalid base64 image: {e}"))
}

fn create_ocr_engine() -> Result<OcrEngine, String> {
    if let Ok(engine) = OcrEngine::TryCreateFromUserProfileLanguages() {
        return Ok(engine);
    }
    let lang = Language::CreateLanguage(&HSTRING::from("en-US"))
        .map_err(|e| format!("Language init failed: {e}"))?;
    OcrEngine::TryCreateFromLanguage(&lang)
        .map_err(|e| format!("Windows OCR engine unavailable: {e}"))
}

pub fn recognize_data_url(data_url: &str) -> Result<WinOcrOutput, String> {
    let bytes = decode_data_url(data_url)?;

    let stream = InMemoryRandomAccessStream::new()
        .map_err(|e| format!("Stream init failed: {e}"))?;
    let writer = DataWriter::CreateDataWriter(&stream)
        .map_err(|e| format!("DataWriter init failed: {e}"))?;
    writer
        .WriteBytes(&bytes)
        .map_err(|e| format!("WriteBytes failed: {e}"))?;
    writer
        .StoreAsync()
        .map_err(|e| format!("StoreAsync failed: {e}"))?
        .get()
        .map_err(|e| format!("StoreAsync wait failed: {e}"))?;
    writer
        .FlushAsync()
        .map_err(|e| format!("FlushAsync failed: {e}"))?
        .get()
        .map_err(|e| format!("FlushAsync wait failed: {e}"))?;
    let _ = writer.DetachStream();

    stream
        .Seek(0)
        .map_err(|e| format!("Stream seek failed: {e}"))?;

    let decoder = BitmapDecoder::CreateAsync(&stream)
        .map_err(|e| format!("BitmapDecoder::CreateAsync failed: {e}"))?
        .get()
        .map_err(|e| format!("BitmapDecoder wait failed: {e}"))?;

    let mut bitmap = decoder
        .GetSoftwareBitmapAsync()
        .map_err(|e| format!("GetSoftwareBitmapAsync failed: {e}"))?
        .get()
        .map_err(|e| format!("GetSoftwareBitmap wait failed: {e}"))?;

    if bitmap.BitmapPixelFormat().ok() != Some(BitmapPixelFormat::Bgra8) {
        bitmap = SoftwareBitmap::Convert(&bitmap, BitmapPixelFormat::Bgra8)
            .map_err(|e| format!("Bitmap convert failed: {e}"))?;
    }

    let engine = create_ocr_engine()?;
    let ocr_result = engine
        .RecognizeAsync(&bitmap)
        .map_err(|e| format!("RecognizeAsync failed: {e}"))?
        .get()
        .map_err(|e| format!("RecognizeAsync wait failed: {e}"))?;

    let ocr_lines = ocr_result
        .Lines()
        .map_err(|e| format!("OCR Lines failed: {e}"))?;

    let mut lines = Vec::with_capacity(ocr_lines.Size().unwrap_or(0) as usize);
    let mut joined_lines = Vec::new();

    for line in ocr_lines {
        let text = line
            .Text()
            .map(|s| s.to_string())
            .unwrap_or_default();

        let mut min_y = f64::MAX;
        let mut max_y = f64::MIN;

        if let Ok(words) = line.Words() {
            for word in words {
                if let Ok(rect) = word.BoundingRect() {
                    let y0 = rect.Y as f64;
                    let y1 = (rect.Y + rect.Height) as f64;
                    if y0 < min_y {
                        min_y = y0;
                    }
                    if y1 > max_y {
                        max_y = y1;
                    }
                }
            }
        }

        if min_y == f64::MAX {
            min_y = 0.0;
            max_y = 0.0;
        }

        joined_lines.push(text.clone());
        lines.push(OcrLineData {
            text,
            y0: min_y,
            y1: max_y,
        });
    }

    Ok(WinOcrOutput {
        text: joined_lines.join("\n"),
        lines,
    })
}
