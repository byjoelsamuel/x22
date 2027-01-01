use crate::text::{base64, fingerprint, is_x22, is_youtube_music, picture_type, quote};
use std::io::{BufRead, Write};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::time::Duration;
use windows::core::Result;
use windows::Foundation::TypedEventHandler;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};

const MAX_COVER: u64 = 8 * 1024 * 1024;
/// Windows counts 100 ns steps since 1601.
const UNIX_EPOCH_MS: i64 = 11_644_473_600_000;

enum Event {
    /// An app started or stopped offering media controls.
    Sessions,
    /// A song (or its cover) changed.
    Song,
    /// Playing, paused or moved.
    Moved,
    Command(String),
    Quit,
}

/// A session we listen to. Stops listening when dropped.
struct Watched {
    session: Session,
    tokens: [i64; 3],
}

impl Watched {
    fn new(session: Session, tx: &Sender<Event>) -> Result<Self> {
        let (a, b, c) = (tx.clone(), tx.clone(), tx.clone());
        let song = session.MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
            let _ = a.send(Event::Song);
            Ok(())
        }))?;
        let playback = session.PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
            let _ = b.send(Event::Moved);
            Ok(())
        }))?;
        let timeline = session.TimelinePropertiesChanged(&TypedEventHandler::new(move |_, _| {
            let _ = c.send(Event::Moved);
            Ok(())
        }))?;
        Ok(Self { session, tokens: [song, playback, timeline] })
    }

    fn id(&self) -> String {
        self.session.SourceAppUserModelId().map(|s| s.to_string()).unwrap_or_default()
    }

    fn playing(&self) -> bool {
        // "Changing" is the gap between two songs.
        self.session.GetPlaybackInfo().and_then(|p| p.PlaybackStatus()).is_ok_and(|s| s == Status::Playing || s == Status::Changing)
    }
}

impl Drop for Watched {
    fn drop(&mut self) {
        let _ = self.session.RemoveMediaPropertiesChanged(self.tokens[0]);
        let _ = self.session.RemovePlaybackInfoChanged(self.tokens[1]);
        let _ = self.session.RemoveTimelinePropertiesChanged(self.tokens[2]);
    }
}

fn watch_all(manager: &Manager, tx: &Sender<Event>) -> Vec<Watched> {
    let Ok(sessions) = manager.GetSessions() else { return vec![] };
    let mut out = vec![];
    for i in 0..sessions.Size().unwrap_or(0) {
        if let Ok(w) = sessions.GetAt(i).and_then(|s| Watched::new(s, tx)) {
            if !is_x22(&w.id()) {
                out.push(w);
            }
        }
    }
    out
}

/// Whoever is playing, YouTube Music first; otherwise the one we were already following.
fn pick<'a>(all: &'a [Watched], last: &str) -> Option<&'a Watched> {
    all.iter()
        .max_by_key(|w| {
            let id = w.id();
            (w.playing(), id == last, is_youtube_music(&id))
        })
}

fn read_cover(cover: &IRandomAccessStreamReference) -> Result<Vec<u8>> {
    let stream = cover.OpenReadAsync()?.join()?;
    let size = stream.Size()?;
    if size == 0 || size > MAX_COVER {
        return Ok(vec![]);
    }
    let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
    let got = reader.LoadAsync(size as u32)?.join()?;
    let mut bytes = vec![0; got as usize];
    reader.ReadBytes(&mut bytes)?;
    Ok(bytes)
}

#[derive(Default)]
struct Song {
    owner: String,
    title: String,
    artist: String,
    album: String,
    /// "None" until a cover arrives; browsers send it a moment after the title.
    cover: Option<(u64, String)>,
}

fn read_song(w: &Watched) -> Result<Song> {
    let p = w.session.TryGetMediaPropertiesAsync()?.join()?;
    let bytes = p.Thumbnail().and_then(|t| read_cover(&t)).unwrap_or_default();
    let cover = picture_type(&bytes).map(|kind| (fingerprint(&bytes), format!("data:{kind};base64,{}", base64(&bytes))));
    let artist = p.Artist()?.to_string();
    Ok(Song {
        owner: w.id(),
        title: p.Title()?.to_string(),
        artist: if artist.is_empty() { p.AlbumArtist()?.to_string() } else { artist },
        album: p.AlbumTitle()?.to_string(),
        cover,
    })
}

/// The JSON for what is playing now. The cover is only included when `with_cover`.
fn describe(w: &Watched, song: &Song, with_cover: bool) -> Result<String> {
    let info = w.session.GetPlaybackInfo()?;
    let can = info.Controls()?;
    let speed = info.PlaybackRate().and_then(|r| r.Value()).unwrap_or(1.0);
    let t = w.session.GetTimelineProperties()?;
    let start = t.StartTime()?.Duration;
    let ms = |ticks: i64| (ticks - start).max(0) / 10_000;
    let updated = t.LastUpdatedTime()?.UniversalTime / 10_000 - UNIX_EPOCH_MS;
    let key = song.cover.as_ref().map_or("null".into(), |(k, _)| format!("\"{k:x}\""));
    let art = match (&song.cover, with_cover) {
        (_, false) => String::new(),
        (Some((_, data)), true) => format!(",\"art\":\"{data}\""),
        (None, true) => ",\"art\":null".into(),
    };
    Ok(format!(
        "{{\"active\":true,\"id\":{},\"title\":{},\"artist\":{},\"album\":{},\"playing\":{},\"duration\":{},\"position\":{},\"updatedAt\":{},\"speed\":{},\"canSeek\":{},\"artKey\":{key}{art}}}",
        quote(&w.id()),
        quote(&song.title),
        quote(&song.artist),
        quote(&song.album),
        w.playing(),
        ms(t.EndTime()?.Duration),
        ms(t.Position()?.Duration),
        updated.max(0),
        if speed.is_finite() && speed > 0.0 { speed } else { 1.0 },
        can.IsPlaybackPositionEnabled()?,
    ))
}

fn control(w: &Watched, command: &str) -> Result<()> {
    let s = &w.session;
    match command.split_once(' ').unwrap_or((command, "")) {
        ("play", _) => s.TryPlayAsync()?.join()?,
        ("pause", _) => s.TryPauseAsync()?.join()?,
        ("toggle", _) => s.TryTogglePlayPauseAsync()?.join()?,
        ("next", _) => s.TrySkipNextAsync()?.join()?,
        ("prev", _) => s.TrySkipPreviousAsync()?.join()?,
        ("seek", ms) => match ms.parse::<i64>() {
            Ok(ms) if (0..=86_400_000).contains(&ms) => {
                let start = s.GetTimelineProperties()?.StartTime()?.Duration;
                s.TryChangePlaybackPositionAsync(start + ms * 10_000)?.join()?
            }
            _ => false,
        },
        _ => false,
    };
    Ok(())
}

pub fn run() -> Result<()> {
    let manager = Manager::RequestAsync()?.join()?;
    let (tx, rx) = channel();

    let sessions = tx.clone();
    manager.SessionsChanged(&TypedEventHandler::new(move |_, _| {
        let _ = sessions.send(Event::Sessions);
        Ok(())
    }))?;
    let input = tx.clone();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines() {
            let Ok(line) = line else { break };
            if input.send(Event::Command(line.trim().to_string())).is_err() {
                break;
            }
        }
        let _ = input.send(Event::Quit); // x22 has closed
    });

    let mut all = watch_all(&manager, &tx);
    let mut last = String::new();
    let mut song = Song::default();
    let mut sent = String::new();
    let mut sent_cover = None;
    let mut stale = true;
    loop {
        let current = pick(&all, &last);
        let line = match current {
            None => "{\"active\":false}".to_string(),
            Some(w) => {
                last = w.id();
                if stale || song.owner != last {
                    match read_song(w) {
                        Ok(s) => {
                            song = s;
                            stale = false;
                        }
                        Err(_) => stale = true, // the app went away, or is still starting: try again below
                    }
                }
                let cover = song.cover.as_ref().map(|c| c.0);
                match describe(w, &song, false) {
                    Ok(line) if sent_cover != Some(cover) => {
                        sent_cover = Some(cover);
                        describe(w, &song, true).unwrap_or(line)
                    }
                    Ok(line) => line,
                    Err(_) => "{\"active\":false}".to_string(),
                }
            }
        };
        if line == "{\"active\":false}" {
            sent_cover = None; // x22 forgets the cover too
        }
        if line != sent {
            let mut out = std::io::stdout().lock();
            if writeln!(out, "{line}").and_then(|_| out.flush()).is_err() {
                return Ok(());
            }
            sent = line;
        }

        // Wait for something to happen, then take everything that happened together.
        let mut next = match rx.recv_timeout(Duration::from_secs(3)) {
            Ok(e) => Some(e),
            Err(RecvTimeoutError::Timeout) => None,
            Err(RecvTimeoutError::Disconnected) => return Ok(()),
        };
        while let Some(event) = next {
            match event {
                Event::Quit => return Ok(()),
                Event::Song => stale = true,
                Event::Moved => {}
                Event::Sessions => {
                    all = watch_all(&manager, &tx);
                    stale = true;
                }
                Event::Command(c) => {
                    if let Some(w) = pick(&all, &last) {
                        let _ = control(w, &c);
                    }
                }
            }
            next = rx.recv_timeout(Duration::from_millis(40)).ok();
        }
    }
}
