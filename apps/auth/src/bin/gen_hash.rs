use std::io::{self, BufRead, Write};

fn main() -> anyhow::Result<()> {
    print!("Password: ");
    io::stdout().flush()?;

    let stdin = io::stdin();
    let password = stdin
        .lock()
        .lines()
        .next()
        .ok_or_else(|| anyhow::anyhow!("no input"))??;

    let hash = bcrypt::hash(password.trim(), bcrypt::DEFAULT_COST)?;
    println!("{hash}");
    Ok(())
}
