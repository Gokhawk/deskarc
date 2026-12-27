//! Atomic JSON persistence: write to a temp file, fsync, then rename.
use serde::{de::DeserializeOwned, Serialize};
use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::PathBuf;

pub struct JsonFile {
    path: PathBuf,
}

impl JsonFile {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// A missing file yields the default. An unreadable one is kept as
    /// `<name>.corrupt` instead of being overwritten by the next save.
    pub fn load<T: DeserializeOwned + Default>(&self) -> T {
        let result = match fs::read(&self.path) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| e.to_string()),
            Err(e) if e.kind() == ErrorKind::NotFound => return T::default(),
            Err(e) => Err(e.to_string()),
        };
        result.unwrap_or_else(|e| {
            eprintln!("cannot load {}: {e}", self.path.display());
            self.set_aside();
            T::default()
        })
    }

    /// Renames the file to `<name>.corrupt`.
    pub fn set_aside(&self) {
        if let Err(e) = fs::rename(&self.path, self.path.with_extension("json.corrupt")) {
            eprintln!("cannot back up {}: {e}", self.path.display());
        }
    }

    pub fn save<T: Serialize>(&self, value: &T) -> std::io::Result<()> {
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir)?;
        }
        let tmp = self.path.with_extension("json.tmp");
        let mut file = File::create(&tmp)?;
        file.write_all(&serde_json::to_vec_pretty(value)?)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp, &self.path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(name: &str) -> JsonFile {
        let dir = std::env::temp_dir().join(format!("deskarc-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        JsonFile::new(dir.join("data.json"))
    }

    #[test]
    fn round_trip_leaves_no_temp_file() {
        let f = file("roundtrip");
        assert_eq!(f.load::<Vec<u32>>(), Vec::<u32>::new());
        f.save(&vec![1u32, 2]).unwrap();
        f.save(&vec![3u32]).unwrap();
        assert_eq!(f.load::<Vec<u32>>(), vec![3]);
        let dir = f.path.parent().unwrap();
        assert_eq!(fs::read_dir(dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn corrupt_file_is_backed_up() {
        let f = file("corrupt");
        f.save(&1u32).unwrap();
        fs::write(&f.path, b"{oops").unwrap();
        assert_eq!(f.load::<u32>(), 0);
        let backup = f.path.with_extension("json.corrupt");
        assert_eq!(fs::read(&backup).unwrap(), b"{oops");
        fs::remove_dir_all(f.path.parent().unwrap()).unwrap();
    }
}
