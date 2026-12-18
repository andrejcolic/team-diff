# Team Diff — LoL Custom Lobby Balancer

Desktop Windows aplikacija (`.exe`) koja iz screenshota LoL custom lobija čita igrače i njihove rankove, poređa ih po ranku u 5 matchup parova, rasporedi po suprotnim timovima (nikad u istom timu, uz nasumično balansiranje) i svakom paru dodeli nasumičnu rolu.

## Kako se koristi
1. Skini `TeamDiff.exe` iz **Releases** sekcije i pokreni ga dvoklikom (ne zahteva instalaciju ni internet).
2. Napravi screenshot custom lobija i nalepi ga u aplikaciju (`Ctrl+V`) ili prevuci sliku.
3. Po potrebi ručno ispravi neko ime ili rank u tabeli.
4. Klikni **Generiši timove** (ili **Reroll** za novu kombinaciju timova i rola) i **Kopiraj za chat** da nalepiš u LoL lobby ili Discord.

## Pokretanje iz koda (za developere)
```bash
npm install
npm test
npm start
```

## Build `.exe` fajla
```bash
npm run build
```
Gotov portable `.exe` se kreira u `dist/` folderu.

## Credits
Shout out za sinišu za originalnu ideju
