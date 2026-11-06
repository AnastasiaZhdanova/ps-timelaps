# Parity checklist

- [ ] Brush stroke, eraser, fill, gradient, paste, transform, filter, layer ops produce frames
- [ ] Undo/redo with `recordUndo` ON shows the change; OFF removes it, redo restores it
- [ ] New action after undo (OFF) permanently removes the discarded frames
- [ ] Zoom, rotate, pan appear in the video when `recordViewChanges` is ON, absent when OFF
- [ ] `canvas` mode shows no UI; `fullUI` shows the Photoshop window
- [ ] Pause/resume; purge asks confirmation; purged data cannot be recovered
- [ ] Kill Photoshop mid-session, reopen the document, recording continues, nothing lost
- [ ] Export Full length at 1080p and 4K, H.264 plays in common players
- [ ] Export fps is user-chosen; last-frame hold works
- [ ] Canvas resize or crop mid-session does not corrupt the video
- [ ] Drawing feels unchanged with recording ON (subjective test plus timing log)
- [ ] User's PSD is byte-identical after a recorded session (no history pollution)
