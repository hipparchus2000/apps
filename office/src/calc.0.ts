
(function(){
'use strict';
var LANGS: string[] =['en','es','de','fr','pt','it','nl','pl','ru','zh','ja'];
var FLAGS: Record<string, string> ={en:'🇬🇧 English',es:'🇪🇸 Español',de:'🇩🇪 Deutsch',fr:'🇫🇷 Français',pt:'🇵🇹 Português',it:'🇮🇹 Italiano',nl:'🇳🇱 Nederlands',pl:'🇵🇱 Polski',ru:'🇷🇺 Русский',zh:'🇨🇳 中文',ja:'🇯🇵 日本語'};
var STRINGS: Record<string, string[]> ={"Blocked.":["Bloqueado.","Blockiert.","Bloqué.","Bloqueado.","Bloccato.","Geblokkeerd.","Zablokowane.","Заблокировано.","已阻挡。","ブロックされました。"],"Computer passes.":["El ordenador pasa.","Der Computer passt.","L'ordinateur passe.","O computador passa.","Il computer passa.","De computer past.","Komputer pasuje.","Компьютер пасует.","电脑跳过。","コンピュータはパスします。"],"Create a table to get started.":["Crea una tabla para empezar.","Erstellen Sie eine Tabelle, um zu beginnen.","Créez une table pour commencer.","Crie uma tabela para começar.","Crea una tabella per iniziare.","Maak een tabel om te beginnen.","Utwórz tabelę, aby rozpocząć.","Создайте таблицу, чтобы начать.","创建表以开始。","テーブルを作成して開始してください。"],"Done — score {n}":["Hecho — puntuación {n}","Fertig — Punktestand {n}","Terminé — score {n}","Concluído — pontuação {n}","Fatto — punteggio {n}","Klaar — score {n}","Gotowe — wynik {n}","Готово — счёт {n}","完成 — 分数 {n}","完了 — スコア {n}"],"Game over — score {n}":["Fin del juego — puntuación {n}","Spiel vorbei — Punktestand {n}","Partie terminée — score {n}","Fim do jogo — pontuação {n}","Fine della partita — punteggio {n}","Game over — score {n}","Koniec gry — wynik {n}","Игра окончена — счёт {n}","游戏结束 — 分数 {n}","ゲームオーバー — スコア {n}"],"Generating…":["Generando…","Wird erzeugt…","Génération…","A gerar…","Generazione…","Genereren…","Generowanie…","Генерация…","正在生成…","生成中…"],"Guess a letter.":["Adivina una letra.","Rate einen Buchstaben.","Devinez une lettre.","Adivinhe uma letra.","Indovina una lettera.","Raad een letter.","Zgadnij literę.","Угадайте букву.","猜一个字母。","文字を当ててください。"],"Hole {n}":["Hoyo {n}","Loch {n}","Trou {n}","Buraco {n}","Buca {n}","Hole {n}","Dołek {n}","Лунка {n}","球洞 {n}","ホール {n}"],"Level {n}":["Nivel {n}","Level {n}","Niveau {n}","Nível {n}","Livello {n}","Niveau {n}","Poziom {n}","Уровень {n}","等级 {n}","レベル {n}"],"Move {n}":["Movimiento {n}","Zug {n}","Coup {n}","Jogada {n}","Mossa {n}","Zet {n}","Ruch {n}","Ход {n}","步 {n}","手 {n}"],"No matches":["Sin coincidencias","Keine Treffer","Aucun résultat","Sem resultados","Nessuna corrispondenza","Geen resultaten","Brak wyników","Нет совпадений","无匹配","一致なし"],"No note selected":["Ninguna nota seleccionada","Keine Notiz ausgewählt","Aucune note sélectionnée","Nenhuma nota selecionada","Nessuna nota selezionata","Geen notitie geselecteerd","Nie wybrano notatki","Заметка не выбрана","未选择笔记","メモが選択されていません"],"No notes match that search.":["Ninguna nota coincide con esa búsqueda.","Keine Notizen entsprechen dieser Suche.","Aucune note ne correspond à cette recherche.","Nenhuma nota corresponde a essa pesquisa.","Nessuna nota corrisponde a questa ricerca.","Geen notities komen overeen met die zoekopdracht.","Żadne notatki nie pasują do tego wyszukiwania.","Нет заметок, соответствующих этому поиску.","没有符合该搜索的笔记。","その検索に一致するメモはありません。"],"No notes yet. Press \"New note\".":["Aún no hay notas. Pulsa «Nueva nota».","Noch keine Notizen. Drücken Sie „Neue Notiz“.","Aucune note pour le moment. Appuyez sur « Nouvelle note ».","Ainda não há notas. Prima «Nova nota».","Ancora nessuna nota. Premi «Nuova nota».","Nog geen notities. Druk op \"Nieuwe notitie\".","Brak notatek. Naciśnij „Nowa notatka”.","Заметок пока нет. Нажмите «Новая заметка».","尚无笔记。按“新建笔记”。","まだメモはありません。「新規メモ」を押してください。"],"No photos yet. Use “Add photos…” or add sample placeholders.":["Aún no hay fotos. Usa «Añadir fotos…» o añade marcadores de ejemplo.","Noch keine Fotos. Verwenden Sie „Fotos hinzufügen…“ oder fügen Sie Beispiel-Platzhalter hinzu.","Aucune photo pour le moment. Utilisez « Ajouter des photos… » ou ajoutez des exemples.","Ainda não há fotografias. Use «Adicionar fotografias…» ou adicione exemplos.","Ancora nessuna foto. Usa «Aggiungi foto…» o aggiungi esempi.","Nog geen foto's. Gebruik \"Foto's toevoegen…\" of voeg voorbeeldplaatsaanduidingen toe.","Brak zdjęć. Użyj „Dodaj zdjęcia…” lub dodaj przykładowe obrazy.","Фотографий пока нет. Используйте «Добавить фото…» или добавьте примеры.","尚无照片。使用“添加照片…”或添加示例占位图。","まだ写真はありません。「写真を追加…」を使うか、サンプルを追加してください。"],"No table selected.":["Ninguna tabla seleccionada.","Keine Tabelle ausgewählt.","Aucune table sélectionnée.","Nenhuma tabela selecionada.","Nessuna tabella selezionata.","Geen tabel geselecteerd.","Nie wybrano tabeli.","Таблица не выбрана.","未选择表。","テーブルが選択されていません。"],"Nothing playing":["Nada en reproducción","Es läuft nichts","Rien en lecture","Nada a tocar","Niente in riproduzione","Niets aan het spelen","Nic nie gra","Ничего не играет","没有正在播放","再生中はありません"],"Nothing playing.":["Nada en reproducción.","Es läuft nichts.","Rien en lecture.","Nada a tocar.","Niente in riproduzione.","Niets aan het spelen.","Nic nie gra.","Ничего не играет.","没有正在播放。","再生中はありません。"],"Pairs: {n}":["Parejas: {n}","Paare: {n}","Paires : {n}","Pares: {n}","Coppie: {n}","Paren: {n}","Pary: {n}","Пары: {n}","对子：{n}","ペア：{n}"],"Score {n} · Lives {n} · Level {n}":["Puntuación {n} · Vidas {n} · Nivel {n}","Punktestand {n} · Leben {n} · Level {n}","Score {n} · Vies {n} · Niveau {n}","Pontuação {n} · Vidas {n} · Nível {n}","Punteggio {n} · Vite {n} · Livello {n}","Score {n} · Levens {n} · Niveau {n}","Wynik {n} · Życia {n} · Poziom {n}","Счёт {n} · Жизни {n} · Уровень {n}","分数 {n} · 生命 {n} · 等级 {n}","スコア {n} · ライフ {n} · レベル {n}"],"Score {n} · Lives {n} · Level {n} · Dots {n}":["Puntuación {n} · Vidas {n} · Nivel {n} · Puntos {n}","Punktestand {n} · Leben {n} · Level {n} · Punkte {n}","Score {n} · Vies {n} · Niveau {n} · Points {n}","Pontuação {n} · Vidas {n} · Nível {n} · Pontos {n}","Punteggio {n} · Vite {n} · Livello {n} · Punti {n}","Score {n} · Levens {n} · Niveau {n} · Stippen {n}","Wynik {n} · Życia {n} · Poziom {n} · Kropki {n}","Счёт {n} · Жизни {n} · Уровень {n} · Точки {n}","分数 {n} · 生命 {n} · 等级 {n} · 豆子 {n}","スコア {n} · ライフ {n} · レベル {n} · ドット {n}"],"Score {n} · Wave {n} · Cities {n}/{n} · Incoming {n}":["Puntuación {n} · Oleada {n} · Ciudades {n}/{n} · Entrantes {n}","Punktestand {n} · Welle {n} · Städte {n}/{n} · Anfliegend {n}","Score {n} · Vague {n} · Villes {n}/{n} · En approche {n}","Pontuação {n} · Onda {n} · Cidades {n}/{n} · A caminho {n}","Punteggio {n} · Ondata {n} · Città {n}/{n} · In arrivo {n}","Score {n} · Golf {n} · Steden {n}/{n} · Inkomend {n}","Wynik {n} · Fala {n} · Miasta {n}/{n} · Nadlatujące {n}","Счёт {n} · Волна {n} · Города {n}/{n} · Приближаются {n}","分数 {n} · 波次 {n} · 城市 {n}/{n} · 来袭 {n}","スコア {n} · ウェーブ {n} · 都市 {n}/{n} · 接近中 {n}"],"Slide {n}":["Diapositiva {n}","Folie {n}","Diapositive {n}","Slide {n}","Diapositiva {n}","Dia {n}","Slajd {n}","Слайд {n}","幻灯片 {n}","スライド {n}"],"Tiles: {n}":["Fichas: {n}","Steine: {n}","Tuiles : {n}","Peças: {n}","Tessere: {n}","Stenen: {n}","Płytki: {n}","Плитки: {n}","牌：{n}","タイル：{n}"],"Type 2-15 letters.":["Escribe de 2 a 15 letras.","Geben Sie 2–15 Buchstaben ein.","Saisissez 2 à 15 lettres.","Escreva 2 a 15 letras.","Scrivi da 2 a 15 lettere.","Typ 2–15 letters.","Wpisz 2–15 liter.","Введите от 2 до 15 букв.","输入 2-15 个字母。","2〜15 文字を入力してください。"],"You pass.":["Pasas.","Du passt.","Vous passez.","Você passa.","Passi.","Je past.","Pasujesz.","Вы пасуете.","你跳过。","あなたはパスします。"],"{n} note(s) — autosaved to this browser":["{n} nota(s) — guardado automático en este navegador","{n} Notiz(en) — automatisch in diesem Browser gespeichert","{n} note(s) — enregistrement automatique dans ce navigateur","{n} nota(s) — guardado automático neste navegador","{n} nota/e — salvataggio automatico in questo browser","{n} notitie(s) — automatisch opgeslagen in deze browser","{n} notatek — automatyczny zapis w tej przeglądarce","{n} заметок — автосохранение в этом браузере","{n} 条笔记 — 已自动保存到此浏览器","{n} 件のメモ — このブラウザに自動保存"],"🎉 You made 2048! Keep going…":["🎉 ¡Has llegado a 2048! Sigue…","🎉 Du hast 2048 erreicht! Weiter so…","🎉 Vous avez atteint 2048 ! Continuez…","🎉 Chegou a 2048! Continue…","🎉 Hai raggiunto 2048! Continua…","🎉 Je hebt 2048 gehaald! Ga door…","🎉 Udało się 2048! Graj dalej…","🎉 Вы собрали 2048! Продолжайте…","🎉 你达到了 2048！继续…","🎉 2048 に到達しました！続けましょう…"],"2nd":["2.º","2.","2e","2.º","2°","2e","2.","2-й","第2","2番目"],"BIN":["BIN","BIN","BIN","BIN","BIN","BIN","BIN","BIN","BIN","BIN"],"DEG":["DEG","DEG","DEG","DEG","DEG","DEG","DEG","DEG","DEG","DEG"],"DEG/RAD/GRAD":["DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD","DEG/RAD/GRAD"],"GRAD":["GRAD","GRAD","GRAD","GRAD","GRAD","GRAD","GRAD","GRAD","GRAD","GRAD"],"HEX":["HEX","HEX","HEX","HEX","HEX","HEX","HEX","HEX","HEX","HEX"],"Instruments":["Instrumentos","Instrumente","Instruments","Instrumentos","Strumenti","Instrumenten","Instrumenty","Инструменты","乐器","楽器"],"LED/LCD":["LED/LCD","LED/LCD","LED/LCD","LED/LCD","LED/LCD","LED/LCD","LED/LCD","LED/LCD","LED/LCD","LED/LCD"],"Language":["Idioma","Sprache","Langue","Idioma","Lingua","Taal","Język","Язык","语言","言語"],"PROGRAMMER":["PROGRAMADOR","PROGRAMMIERER","PROGRAMMEUR","PROGRAMADOR","PROGRAMMATORE","PROGRAMMEUR","PROGRAMISTA","ПРОГРАММИСТ","程序员","プログラマー"],"RAD":["RAD","RAD","RAD","RAD","RAD","RAD","RAD","RAD","RAD","RAD"],"SCIENTIFIC":["CIENTÍFICA","WISSENSCHAFTLICH","SCIENTIFIQUE","CIENTÍFICA","SCIENTIFICA","WETENSCHAPPELIJK","NAUKOWY","НАУЧНЫЙ","科学","科学"],"Scientific Calculator":["Calculadora científica","Wissenschaftlicher Taschenrechner","Calculatrice scientifique","Calculadora científica","Calcolatrice scientifica","Wetenschappelijke rekenmachine","Kalkulator naukowy","Научный калькулятор","科学计算器","関数電卓"]};
var PHRASES: Record<string, Record<string, string>> ={"Welcome":{"es":"Bienvenido","de":"Willkommen","fr":"Bienvenue","pt":"Bem-vindo","it":"Benvenuto","nl":"Welkom","pl":"Witaj","ru":"Добро пожаловать","zh":"欢迎","ja":"ようこそ"},"Settings":{"es":"Ajustes","de":"Einstellungen","fr":"Paramètres","pt":"Definições","it":"Impostazioni","nl":"Instellingen","pl":"Ustawienia","ru":"Настройки","zh":"设置","ja":"設定"},"Shut down":{"es":"Apagar","de":"Herunterfahren","fr":"Éteindre","pt":"Desligar","it":"Spegnere","nl":"Afsluiten","pl":"Wyłącz","ru":"Выключить","zh":"关机","ja":"シャットダウン"},"Restart":{"es":"Reiniciar","de":"Neustart","fr":"Redémarrer","pt":"Reiniciar","it":"Riavvia","nl":"Herstarten","pl":"Uruchom ponownie","ru":"Перезагрузить","zh":"重启","ja":"再起動"},"Sleep":{"es":"Reposo","de":"Ruhezustand","fr":"Veille","pt":"Suspender","it":"Sospensione","nl":"Slaapstand","pl":"Uśpienie","ru":"Сон","zh":"睡眠","ja":"スリープ"},"Copy":{"es":"Copiar","de":"Kopieren","fr":"Copier","pt":"Copiar","it":"Copia","nl":"Kopiëren","pl":"Kopiuj","ru":"Копировать","zh":"复制","ja":"コピー"},"Paste":{"es":"Pegar","de":"Einfügen","fr":"Coller","pt":"Colar","it":"Incolla","nl":"Plakken","pl":"Wklej","ru":"Вставить","zh":"粘贴","ja":"貼り付け"},"Cut":{"es":"Cortar","de":"Ausschneiden","fr":"Couper","pt":"Cortar","it":"Taglia","nl":"Knippen","pl":"Wytnij","ru":"Вырезать","zh":"剪切","ja":"切り取り"},"Print":{"es":"Imprimir","de":"Drucken","fr":"Imprimer","pt":"Imprimir","it":"Stampa","nl":"Afdrukken","pl":"Drukuj","ru":"Печать","zh":"打印","ja":"印刷"},"File":{"es":"Archivo","de":"Datei","fr":"Fichier","pt":"Ficheiro","it":"File","nl":"Bestand","pl":"Plik","ru":"Файл","zh":"文件","ja":"ファイル"},"Edit":{"es":"Editar","de":"Bearbeiten","fr":"Modifier","pt":"Editar","it":"Modifica","nl":"Bewerken","pl":"Edytuj","ru":"Правка","zh":"编辑","ja":"編集"},"View":{"es":"Ver","de":"Ansicht","fr":"Affichage","pt":"Ver","it":"Vista","nl":"Weergave","pl":"Widok","ru":"Вид","zh":"查看","ja":"表示"},"Help":{"es":"Ayuda","de":"Hilfe","fr":"Aide","pt":"Ajuda","it":"Aiuto","nl":"Help","pl":"Pomoc","ru":"Справка","zh":"帮助","ja":"ヘルプ"},"Search":{"es":"Buscar","de":"Suchen","fr":"Rechercher","pt":"Pesquisar","it":"Cerca","nl":"Zoeken","pl":"Wyszukaj","ru":"Поиск","zh":"搜索","ja":"検索"},"Save":{"es":"Guardar","de":"Speichern","fr":"Enregistrer","pt":"Guardar","it":"Salva","nl":"Opslaan","pl":"Zapisz","ru":"Сохранить","zh":"保存","ja":"保存"},"Open":{"es":"Abrir","de":"Öffnen","fr":"Ouvrir","pt":"Abrir","it":"Apri","nl":"Openen","pl":"Otwórz","ru":"Открыть","zh":"打开","ja":"開く"},"Close":{"es":"Cerrar","de":"Schließen","fr":"Fermer","pt":"Fechar","it":"Chiudi","nl":"Sluiten","pl":"Zamknij","ru":"Закрыть","zh":"关闭","ja":"閉じる"},"Cancel":{"es":"Cancelar","de":"Abbrechen","fr":"Annuler","pt":"Cancelar","it":"Annulla","nl":"Annuleren","pl":"Anuluj","ru":"Отмена","zh":"取消","ja":"キャンセル"},"OK":{"es":"Aceptar","de":"OK","fr":"OK","pt":"OK","it":"OK","nl":"OK","pl":"OK","ru":"ОК","zh":"确定","ja":"OK"},"Delete":{"es":"Eliminar","de":"Löschen","fr":"Supprimer","pt":"Eliminar","it":"Elimina","nl":"Verwijderen","pl":"Usuń","ru":"Удалить","zh":"删除","ja":"削除"},"Rename":{"es":"Renombrar","de":"Umbenennen","fr":"Renommer","pt":"Renomear","it":"Rinomina","nl":"Hernoemen","pl":"Zmień nazwę","ru":"Переименовать","zh":"重命名","ja":"名前の変更"},"New":{"es":"Nuevo","de":"Neu","fr":"Nouveau","pt":"Novo","it":"Nuovo","nl":"Nieuw","pl":"Nowy","ru":"Новый","zh":"新建","ja":"新規"},"Back":{"es":"Atrás","de":"Zurück","fr":"Retour","pt":"Voltar","it":"Indietro","nl":"Terug","pl":"Wstecz","ru":"Назад","zh":"返回","ja":"戻る"},"Home":{"es":"Inicio","de":"Startseite","fr":"Accueil","pt":"Início","it":"Home","nl":"Home","pl":"Strona główna","ru":"Главная","zh":"主页","ja":"ホーム"},"Refresh":{"es":"Actualizar","de":"Aktualisieren","fr":"Actualiser","pt":"Atualizar","it":"Aggiorna","nl":"Vernieuwen","pl":"Odśwież","ru":"Обновить","zh":"刷新","ja":"更新"},"Install":{"es":"Instalar","de":"Installieren","fr":"Installer","pt":"Instalar","it":"Installa","nl":"Installeren","pl":"Instaluj","ru":"Установить","zh":"安装","ja":"インストール"},"Update":{"es":"Actualizar","de":"Aktualisieren","fr":"Mettre à jour","pt":"Atualizar","it":"Aggiorna","nl":"Bijwerken","pl":"Aktualizuj","ru":"Обновить","zh":"更新","ja":"アップデート"},"Language":{"es":"Idioma","de":"Sprache","fr":"Langue","pt":"Idioma","it":"Lingua","nl":"Taal","pl":"Język","ru":"Язык","zh":"语言","ja":"言語"},"Keyboard":{"es":"Teclado","de":"Tastatur","fr":"Clavier","pt":"Teclado","it":"Tastiera","nl":"Toetsenbord","pl":"Klawiatura","ru":"Клавиатура","zh":"键盘","ja":"キーボード"},"Weather":{"es":"Tiempo","de":"Wetter","fr":"Météo","pt":"Tempo","it":"Meteo","nl":"Weer","pl":"Pogoda","ru":"Погода","zh":"天气","ja":"天気"},"Calendar":{"es":"Calendario","de":"Kalender","fr":"Calendrier","pt":"Calendário","it":"Calendario","nl":"Kalender","pl":"Kalendarz","ru":"Календарь","zh":"日历","ja":"カレンダー"},"Clock":{"es":"Reloj","de":"Uhr","fr":"Horloge","pt":"Relógio","it":"Orologio","nl":"Klok","pl":"Zegar","ru":"Часы","zh":"时钟","ja":"時計"},"Photos":{"es":"Fotos","de":"Fotos","fr":"Photos","pt":"Fotografias","it":"Foto","nl":"Foto's","pl":"Zdjęcia","ru":"Фотографии","zh":"照片","ja":"写真"},"Music":{"es":"Música","de":"Musik","fr":"Musique","pt":"Música","it":"Musica","nl":"Muziek","pl":"Muzyka","ru":"Музыка","zh":"音乐","ja":"音楽"},"Email":{"es":"Correo","de":"E-Mail","fr":"E-mail","pt":"E-mail","it":"E-mail","nl":"E-mail","pl":"Poczta","ru":"Почта","zh":"邮件","ja":"メール"},"Notes":{"es":"Notas","de":"Notizen","fr":"Notes","pt":"Notas","it":"Note","nl":"Notities","pl":"Notatki","ru":"Заметки","zh":"笔记","ja":"メモ"},"Calculator":{"es":"Calculadora","de":"Rechner","fr":"Calculatrice","pt":"Calculadora","it":"Calcolatrice","nl":"Rekenmachine","pl":"Kalkulator","ru":"Калькулятор","zh":"计算器","ja":"電卓"},"Browser":{"es":"Navegador","de":"Browser","fr":"Navigateur","pt":"Navegador","it":"Browser","nl":"Browser","pl":"Przeglądarka","ru":"Браузер","zh":"浏览器","ja":"ブラウザ"},"Desktop":{"es":"Escritorio","de":"Desktop","fr":"Bureau","pt":"Ambiente de trabalho","it":"Desktop","nl":"Bureaublad","pl":"Pulpit","ru":"Рабочий стол","zh":"桌面","ja":"デスクトップ"},"Apps":{"es":"Aplicaciones","de":"Apps","fr":"Applications","pt":"Aplicações","it":"App","nl":"Apps","pl":"Aplikacje","ru":"Приложения","zh":"应用","ja":"アプリ"},"Games":{"es":"Juegos","de":"Spiele","fr":"Jeux","pt":"Jogos","it":"Giochi","nl":"Games","pl":"Gry","ru":"Игры","zh":"游戏","ja":"ゲーム"},"Score":{"es":"Puntuación","de":"Punktestand","fr":"Score","pt":"Pontuação","it":"Punteggio","nl":"Score","pl":"Wynik","ru":"Счёт","zh":"分数","ja":"スコア"},"New game":{"es":"Nueva partida","de":"Neues Spiel","fr":"Nouvelle partie","pt":"Novo jogo","it":"Nuova partita","nl":"Nieuw spel","pl":"Nowa gra","ru":"Новая игра","zh":"新游戏","ja":"新しいゲーム"},"Pause":{"es":"Pausa","de":"Pause","fr":"Pause","pt":"Pausa","it":"Pausa","nl":"Pauze","pl":"Pauza","ru":"Пауза","zh":"暂停","ja":"一時停止"},"Resume":{"es":"Continuar","de":"Fortsetzen","fr":"Reprendre","pt":"Continuar","it":"Riprendi","nl":"Hervatten","pl":"Wznów","ru":"Продолжить","zh":"继续","ja":"再開"},"Level":{"es":"Nivel","de":"Level","fr":"Niveau","pt":"Nível","it":"Livello","nl":"Niveau","pl":"Poziom","ru":"Уровень","zh":"等级","ja":"レベル"},"Lives":{"es":"Vidas","de":"Leben","fr":"Vies","pt":"Vidas","it":"Vite","nl":"Levens","pl":"Życia","ru":"Жизни","zh":"生命","ja":"ライフ"},"Time":{"es":"Hora","de":"Zeit","fr":"Heure","pt":"Hora","it":"Ora","nl":"Tijd","pl":"Czas","ru":"Время","zh":"时间","ja":"時間"},"Date":{"es":"Fecha","de":"Datum","fr":"Date","pt":"Data","it":"Data","nl":"Datum","pl":"Data","ru":"Дата","zh":"日期","ja":"日付"},"Today":{"es":"Hoy","de":"Heute","fr":"Aujourd'hui","pt":"Hoje","it":"Oggi","nl":"Vandaag","pl":"Dzisiaj","ru":"Сегодня","zh":"今天","ja":"今日"},"Tomorrow":{"es":"Mañana","de":"Morgen","fr":"Demain","pt":"Amanhã","it":"Domani","nl":"Morgen","pl":"Jutro","ru":"Завтра","zh":"明天","ja":"明日"},"Yes":{"es":"Sí","de":"Ja","fr":"Oui","pt":"Sim","it":"Sì","nl":"Ja","pl":"Tak","ru":"Да","zh":"是","ja":"はい"},"No":{"es":"No","de":"Nein","fr":"Non","pt":"Não","it":"No","nl":"Nee","pl":"Nie","ru":"Нет","zh":"否","ja":"いいえ"},"On":{"es":"Activado","de":"Ein","fr":"Activé","pt":"Ligado","it":"Attivo","nl":"Aan","pl":"Włączone","ru":"Вкл","zh":"开","ja":"オン"},"Off":{"es":"Desactivado","de":"Aus","fr":"Désactivé","pt":"Desligado","it":"Disattivo","nl":"Uit","pl":"Wyłączone","ru":"Выкл","zh":"关","ja":"オフ"},"Volume":{"es":"Volumen","de":"Lautstärke","fr":"Volume","pt":"Volume","it":"Volume","nl":"Volume","pl":"Głośność","ru":"Громкость","zh":"音量","ja":"音量"},"Brightness":{"es":"Brillo","de":"Helligkeit","fr":"Luminosité","pt":"Brilho","it":"Luminosità","nl":"Helderheid","pl":"Jasność","ru":"Яркость","zh":"亮度","ja":"明るさ"},"Network":{"es":"Red","de":"Netzwerk","fr":"Réseau","pt":"Rede","it":"Rete","nl":"Netwerk","pl":"Sieć","ru":"Сеть","zh":"网络","ja":"ネットワーク"},"Battery":{"es":"Batería","de":"Akku","fr":"Batterie","pt":"Bateria","it":"Batteria","nl":"Batterij","pl":"Bateria","ru":"Батарея","zh":"电池","ja":"バッテリー"},"User":{"es":"Usuario","de":"Benutzer","fr":"Utilisateur","pt":"Utilizador","it":"Utente","nl":"Gebruiker","pl":"Użytkownik","ru":"Пользователь","zh":"用户","ja":"ユーザー"},"Password":{"es":"Contraseña","de":"Passwort","fr":"Mot de passe","pt":"Palavra-passe","it":"Password","nl":"Wachtwoord","pl":"Hasło","ru":"Пароль","zh":"密码","ja":"パスワード"},"Log in":{"es":"Iniciar sesión","de":"Anmelden","fr":"Se connecter","pt":"Iniciar sessão","it":"Accedi","nl":"Inloggen","pl":"Zaloguj się","ru":"Войти","zh":"登录","ja":"ログイン"},"Log out":{"es":"Cerrar sesión","de":"Abmelden","fr":"Se déconnecter","pt":"Terminar sessão","it":"Esci","nl":"Uitloggen","pl":"Wyloguj się","ru":"Выйти","zh":"退出","ja":"ログアウト"},"Lock":{"es":"Bloquear","de":"Sperren","fr":"Verrouiller","pt":"Bloquear","it":"Blocca","nl":"Vergrendelen","pl":"Zablokuj","ru":"Заблокировать","zh":"锁定","ja":"ロック"},"Error":{"es":"Error","de":"Fehler","fr":"Erreur","pt":"Erro","it":"Errore","nl":"Fout","pl":"Błąd","ru":"Ошибка","zh":"错误","ja":"エラー"},"Loading":{"es":"Cargando","de":"Lädt","fr":"Chargement","pt":"A carregar","it":"Caricamento","nl":"Laden","pl":"Ładowanie","ru":"Загрузка","zh":"加载中","ja":"読み込み中"},"Ready":{"es":"Listo","de":"Bereit","fr":"Prêt","pt":"Pronto","it":"Pronto","nl":"Gereed","pl":"Gotowe","ru":"Готово","zh":"就绪","ja":"準備完了"},"Done":{"es":"Hecho","de":"Fertig","fr":"Terminé","pt":"Concluído","it":"Fatto","nl":"Klaar","pl":"Gotowe","ru":"Готово","zh":"完成","ja":"完了"},"Add":{"es":"Añadir","de":"Hinzufügen","fr":"Ajouter","pt":"Adicionar","it":"Aggiungi","nl":"Toevoegen","pl":"Dodaj","ru":"Добавить","zh":"添加","ja":"追加"},"Remove":{"es":"Quitar","de":"Entfernen","fr":"Retirer","pt":"Remover","it":"Rimuovi","nl":"Verwijderen","pl":"Usuń","ru":"Удалить","zh":"移除","ja":"削除"},"Temperature":{"es":"Temperatura","de":"Temperatur","fr":"Température","pt":"Temperatura","it":"Temperatura","nl":"Temperatuur","pl":"Temperatura","ru":"Температура","zh":"温度","ja":"気温"},"Change":{"es":"Cambiar","de":"Ändern","fr":"Changer","pt":"Alterar","it":"Modifica","nl":"Wijzigen","pl":"Zmień","ru":"Изменить","zh":"更改","ja":"変更"},"Game over":{"es":"Fin del juego","de":"Spiel vorbei","fr":"Partie terminée","pt":"Fim do jogo","it":"Fine della partita","nl":"Game over","pl":"Koniec gry","ru":"Игра окончена","zh":"游戏结束","ja":"ゲームオーバー"},"You win":{"es":"Has ganado","de":"Du gewinnst","fr":"Vous gagnez","pt":"Você venceu","it":"Hai vinto","nl":"Je wint","pl":"Wygrana","ru":"Вы выиграли","zh":"你赢了","ja":"勝ちました"},"You lose":{"es":"Has perdido","de":"Du verlierst","fr":"Vous perdez","pt":"Você perdeu","it":"Hai perso","nl":"Je verliest","pl":"Przegrana","ru":"Вы проиграли","zh":"你输了","ja":"負けました"},"Start":{"es":"Empezar","de":"Start","fr":"Commencer","pt":"Começar","it":"Inizia","nl":"Start","pl":"Start","ru":"Старт","zh":"开始","ja":"スタート"},"Undo":{"es":"Deshacer","de":"Rückgängig","fr":"Annuler","pt":"Desfazer","it":"Annulla","nl":"Ongedaan maken","pl":"Cofnij","ru":"Отменить","zh":"撤销","ja":"元に戻す"},"Hint":{"es":"Pista","de":"Hinweis","fr":"Indice","pt":"Dica","it":"Suggerimento","nl":"Hint","pl":"Podpowiedź","ru":"Подсказка","zh":"提示","ja":"ヒント"},"Moves":{"es":"Movimientos","de":"Züge","fr":"Coups","pt":"Jogadas","it":"Mosse","nl":"Zetten","pl":"Ruchy","ru":"Ходы","zh":"步数","ja":"手数"},"Best":{"es":"Mejor","de":"Bestleistung","fr":"Meilleur","pt":"Melhor","it":"Migliore","nl":"Beste","pl":"Najlepszy","ru":"Лучший","zh":"最佳","ja":"ベスト"},"Easy":{"es":"Fácil","de":"Leicht","fr":"Facile","pt":"Fácil","it":"Facile","nl":"Makkelijk","pl":"Łatwy","ru":"Лёгкий","zh":"简单","ja":"簡単"},"Medium":{"es":"Medio","de":"Mittel","fr":"Moyen","pt":"Médio","it":"Medio","nl":"Gemiddeld","pl":"Średni","ru":"Средний","zh":"中等","ja":"普通"},"Hard":{"es":"Difícil","de":"Schwer","fr":"Difficile","pt":"Difícil","it":"Difficile","nl":"Moeilijk","pl":"Trudny","ru":"Сложный","zh":"困难","ja":"難しい"},"Player":{"es":"Jugador","de":"Spieler","fr":"Joueur","pt":"Jogador","it":"Giocatore","nl":"Speler","pl":"Gracz","ru":"Игрок","zh":"玩家","ja":"プレイヤー"},"New Game":{"es":"Nueva partida","de":"Neues Spiel","fr":"Nouvelle partie","pt":"Novo jogo","it":"Nuova partita","nl":"Nieuw spel","pl":"Nowa gra","ru":"Новая игра","zh":"新游戏","ja":"新しいゲーム"},"Difficulty":{"es":"Dificultad","de":"Schwierigkeit","fr":"Difficulté","pt":"Dificuldade","it":"Difficoltà","nl":"Moeilijkheid","pl":"Poziom trudności","ru":"Сложность","zh":"难度","ja":"難易度"},"Beginner":{"es":"Principiante","de":"Anfänger","fr":"Débutant","pt":"Iniciante","it":"Principiante","nl":"Beginner","pl":"Początkujący","ru":"Новичок","zh":"初级","ja":"初級"},"Intermediate":{"es":"Intermedio","de":"Fortgeschritten","fr":"Intermédiaire","pt":"Intermédio","it":"Intermedio","nl":"Gemiddeld","pl":"Średni","ru":"Средний","zh":"中级","ja":"中級"},"Expert":{"es":"Experto","de":"Experte","fr":"Expert","pt":"Especialista","it":"Esperto","nl":"Expert","pl":"Ekspert","ru":"Эксперт","zh":"专家","ja":"上級"},"Next":{"es":"Siguiente","de":"Weiter","fr":"Suivant","pt":"Seguinte","it":"Avanti","nl":"Volgende","pl":"Następny","ru":"Далее","zh":"下一个","ja":"次へ"},"Speed":{"es":"Velocidad","de":"Geschwindigkeit","fr":"Vitesse","pt":"Velocidade","it":"Velocità","nl":"Snelheid","pl":"Prędkość","ru":"Скорость","zh":"速度","ja":"速度"},"Slow":{"es":"Lento","de":"Langsam","fr":"Lent","pt":"Lento","it":"Lento","nl":"Langzaam","pl":"Wolno","ru":"Медленно","zh":"慢","ja":"遅い"},"Fast":{"es":"Rápido","de":"Schnell","fr":"Rapide","pt":"Rápido","it":"Veloce","nl":"Snel","pl":"Szybko","ru":"Быстро","zh":"快","ja":"速い"},"Health":{"es":"Salud","de":"Gesundheit","fr":"Santé","pt":"Saúde","it":"Salute","nl":"Gezondheid","pl":"Zdrowie","ru":"Здоровье","zh":"健康","ja":"体力"},"Coins":{"es":"Monedas","de":"Münzen","fr":"Pièces","pt":"Moedas","it":"Monete","nl":"Munten","pl":"Monety","ru":"Монеты","zh":"金币","ja":"コイン"},"Roll Dice":{"es":"Tirar dados","de":"Würfeln","fr":"Lancer les dés","pt":"Lançar dados","it":"Tira i dadi","nl":"Gooi dobbelstenen","pl":"Rzuć kostką","ru":"Бросить кубики","zh":"掷骰子","ja":"サイコロを振る"},"Top view":{"es":"Vista superior","de":"Draufsicht","fr":"Vue du dessus","pt":"Vista de cima","it":"Vista dall'alto","nl":"Bovenaanzicht","pl":"Widok z góry","ru":"Вид сверху","zh":"俯视图","ja":"上面図"},"Hole":{"es":"Hoyo","de":"Loch","fr":"Trou","pt":"Buraco","it":"Buca","nl":"Hole","pl":"Dołek","ru":"Лунка","zh":"球洞","ja":"ホール"},"Borne off":{"es":"Fichas fuera","de":"Abgetragen","fr":"Sorties","pt":"Retiradas","it":"Uscite","nl":"Uitgespeeld","pl":"Zebrane","ru":"Выведено","zh":"已移出","ja":"上がり"},"Roll":{"es":"Tirar","de":"Würfeln","fr":"Lancer","pt":"Lançar","it":"Tira","nl":"Gooi","pl":"Rzuć","ru":"Бросить","zh":"掷","ja":"振る"},"Reset":{"es":"Reiniciar","de":"Zurücksetzen","fr":"Réinitialiser","pt":"Repor","it":"Ripristina","nl":"Resetten","pl":"Resetuj","ru":"Сброс","zh":"重置","ja":"リセット"},"People":{"es":"Personas","de":"Personen","fr":"Personnes","pt":"Pessoas","it":"Persone","nl":"Personen","pl":"Osoby","ru":"Люди","zh":"人数","ja":"人数"},"Timer":{"es":"Temporizador","de":"Zeitgeber","fr":"Minuteur","pt":"Temporizador","it":"Timer","nl":"Timer","pl":"Minutnik","ru":"Таймер","zh":"计时器","ja":"タイマー"},"New round":{"es":"Nueva ronda","de":"Neue Runde","fr":"Nouvelle manche","pt":"Nova rodada","it":"Nuovo giro","nl":"Nieuwe ronde","pl":"Nowa runda","ru":"Новый раунд","zh":"新一轮","ja":"新しいラウンド"}};
function norm(v: string | null | undefined): string | null{if(!v)return null;var c=String(v).toLowerCase().replace('_','-').split('-')[0];return LANGS.indexOf(c)>=0?c:null;}
function stored(){try{return norm(localStorage.getItem('lenaos-lang'));}catch{return null;}}
function desktop(){
  try{
    if(window.lenaos&&window.lenaos.language){var a=norm(window.lenaos.language);if(a)return a;}
    if(window.__lenaosLanguage){var b=norm(window.__lenaosLanguage);if(b)return b;}
  }catch{}
  var list=(navigator.languages&&navigator.languages.length)?navigator.languages:[navigator.language];
  for(var i=0;i<list.length;i++){var c=norm(list[i]);if(c)return c;}
  return 'en';
}
var override=stored();
var urlLang=null;try{urlLang=norm(new URLSearchParams(location.search).get('lang'));}catch{}
var lang=override||urlLang||desktop();
var CACHE: Record<string, string> = {};
function esc(s: string){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
var KEYS=Object.keys(PHRASES).sort(function(a,b){return b.length-a.length;});
var REGEXES=KEYS.map(function(key){return new RegExp('(^|[^A-Za-z\\u00C0-\\u024F])('+esc(key)+')(?=$|[^A-Za-z\\u00C0-\\u024F])','gi');});
function phraseFallback(orig: string): string{
  var out=orig,subs: string[] = [];
  KEYS.forEach(function(key,ki){
    var re=REGEXES[ki];re.lastIndex=0;
    out=out.replace(re,function(_m: string,pre: string,hit: string){
      var t=(PHRASES[key]&&PHRASES[key][lang])||key;
      if(hit===hit.toUpperCase()&&hit!==hit.toLowerCase())t=t.toUpperCase();
      subs.push(t);return pre+'\uE000'+(subs.length-1)+'\uE001';});
  });
  return out.replace(/\uE000(\d+)\uE001/g,function(_m: string,i: string){return subs[+i];});
}
function translate(orig: string): string{
  if(typeof orig!=='string'||lang==='en'||!/[A-Za-z]/.test(orig))return orig;
  var ck=lang+'\u0000'+orig;
  if(CACHE[ck]!==undefined)return CACHE[ck];
  var lead=(orig.match(/^\s*/)||[''])[0], trail=(orig.match(/\s*$/)||[''])[0];
  var core=orig.trim().replace(/\s+/g,' ');
  var idx=LANGS.indexOf(lang)-1, out=null;
  if(STRINGS[core]&&STRINGS[core][idx])out=lead+STRINGS[core][idx]+trail;
  if(out===null){
    // numeric template: "Score: 12" / "3 lives left" via {n} keys
    var nums: string[] = [];var tmpl=core.replace(/-?\d+(?:[.,]\d+)?/g,function(n: string){nums.push(n);return '{n}';});
    if(nums.length&&STRINGS[tmpl]&&STRINGS[tmpl][idx]){
      var k=0;out=lead+STRINGS[tmpl][idx].replace(/\{n\}/g,function(){return nums[k++];})+trail;
    }
  }
  if(out===null)out=phraseFallback(orig);
  CACHE[ck]=out;return out;
}
// Canvas text: translate at draw time (games redraw continuously; languagechange event lets static canvases redraw)
try{
  var proto = (window.CanvasRenderingContext2D&&CanvasRenderingContext2D.prototype) as
    (CanvasRenderingContext2D & Record<string, unknown>) | undefined;
  if(proto&&!proto.__lenaosI18n){
    proto.__lenaosI18n=true;
    const canvasProto=proto;
    ['fillText','strokeText','measureText'].forEach(function(name){
      var origFn=canvasProto[name] as
        (this: CanvasRenderingContext2D, ...args: unknown[]) => unknown;
      canvasProto[name]=function(this: CanvasRenderingContext2D, text: string){var args: unknown[] = [].slice.call(arguments);args[0]=translate(String(text));return origFn.apply(this,args);};
    });
  }
}catch{}
var SKIP: Record<string, number> ={SCRIPT:1,STYLE:1,TEXTAREA:1,NOSCRIPT:1,CODE:1,PRE:1};
var applying=false, sel: HTMLDivElement | null = null, titleOrig: string | null = null;
function trText(node: Node){
  var cur=node.nodeValue;
  if(node._lenaosApplied===undefined||cur!==node._lenaosApplied)node._lenaosOrig=cur;
  var next=translate(node._lenaosOrig as string);
  node._lenaosApplied=next;
  if(next!==cur)node.nodeValue=next;
}
function trAttrs(el: Element & { _lenaosAttrs?: Record<string, { orig: string; applied: string }> }){
  ['title','placeholder','aria-label','alt'].forEach(function(a){
    if(!el.getAttribute)return;
    var cur=el.getAttribute(a);if(cur===null)return;
    el._lenaosAttrs=el._lenaosAttrs||{};
    var rec=el._lenaosAttrs[a];
    if(!rec||cur!==rec.applied)rec=el._lenaosAttrs[a]={orig:cur,applied:cur};
    var next=translate(rec.orig);
    if(next!==cur)el.setAttribute(a,next);
    rec.applied=next;
  });
}
function tr(node: Node | null){
  if(!node)return;
  if(node.nodeType===3){trText(node);return;}
  if(node.nodeType!==1)return;
  if((node as Element).id==='lenaosLang'||SKIP[(node as Element).tagName]||(node as HTMLElement).isContentEditable)return;
  trAttrs(node as Element);
  for(var i=0;i<node.childNodes.length;i++)tr(node.childNodes[i]);
}
function apply(){
  applying=true;
  document.documentElement.lang=lang;
  if(titleOrig===null)titleOrig=document.title;
  document.title=translate(titleOrig);
  if(document.body)tr(document.body);
  applying=false;
  try{window.dispatchEvent(new CustomEvent('lenaos-languagechange',{detail:{language:lang}}));}catch{}
}
function setLang(next: string,manual?: boolean){
  lang=norm(next)||'en';CACHE={};
  if(manual){override=lang;try{localStorage.setItem('lenaos-lang',lang);}catch{}}
  syncSelector();
  apply();
}
function syncSelector(){
  if(!sel)return;
  var v=override?lang:'';
  sel.querySelectorAll('.lenaos-lang-chip').forEach(function(chip){
    var on=chip.getAttribute('data-lang')===v;
    chip.classList.toggle('is-active',on);
    chip.setAttribute('aria-pressed',on?'true':'false');
  });
}
function buildSelector(){
  if(sel||!document.body)return;
  if(!document.getElementById('lenaosLangStyle')){
    var st=document.createElement('style');st.id='lenaosLangStyle';st.textContent='.lenaos-lang-dock{position:fixed;top:0;left:0;right:0;z-index:99999;flex:0 0 auto;order:-999;grid-column:1/-1;width:100%;box-sizing:border-box;background:rgba(255,255,255,.96);border-bottom:1px solid rgba(0,0,0,.14);font-family:system-ui,-apple-system,sans-serif}.lenaos-lang-row{display:flex;justify-content:flex-end;align-items:center;min-height:38px;padding:2px 6px;box-sizing:border-box}.lenaos-lang{width:42px;height:34px;padding:0;display:inline-flex;align-items:center;justify-content:center;line-height:1;border:1px solid #c2c8d0;border-radius:8px;background:#fff;color:#111;cursor:pointer}.lenaos-lang-ribbon{display:flex;flex-wrap:wrap;gap:6px;overflow:visible;white-space:normal;justify-content:flex-end;padding:6px;box-sizing:border-box;-webkit-overflow-scrolling:touch;scrollbar-width:thin}.lenaos-lang-ribbon[hidden]{display:none!important}.lenaos-lang-chip{flex:0 0 auto;padding:7px 12px;font-size:14px;line-height:1.2;border:1px solid #c2c8d0;border-radius:999px;background:#fff;color:#111;cursor:pointer}.lenaos-lang-chip.is-active{background:#111;color:#fff;border-color:#111}.lenaos-lang:focus-visible,.lenaos-lang-chip:focus-visible{outline:2px solid #0a64d8;outline-offset:2px}';
    (document.head||document.documentElement).appendChild(st);
  }
  sel=document.createElement('div');
  sel.id='lenaosLangDock';sel.className='lenaos-lang-dock';
  var row=document.createElement('div');row.className='lenaos-lang-row';
  var btn=document.createElement('button');
  btn.type='button';btn.className='lenaos-lang';btn.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="#cfe8ff" stroke="#1a73e8" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="4.5" ry="10" fill="none" stroke="#1a73e8" stroke-width="1.3"/><path d="M2.6 8.5h18.8M2.6 15.5h18.8M12 2v20" fill="none" stroke="#1a73e8" stroke-width="1.3"/></svg>';
  btn.setAttribute('aria-label','Language');btn.title='Language';
  btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','lenaosLangRibbon');
  row.appendChild(btn);
  var ribbon=document.createElement('div');
  ribbon.id='lenaosLangRibbon';ribbon.className='lenaos-lang-ribbon';ribbon.hidden=true;
  ribbon.setAttribute('role','group');ribbon.setAttribute('aria-label','Language');
  function closeRibbon(){ribbon.hidden=true;btn.setAttribute('aria-expanded','false');}
  function chip(value,label){
    var c=document.createElement('button');
    c.type='button';c.className='lenaos-lang-chip';c.textContent=label;
    c.setAttribute('data-lang',value);c.setAttribute('aria-pressed','false');
    c.onclick=function(){
      if(value===''){override=null;try{localStorage.removeItem('lenaos-lang');}catch(e){}lang=desktop();CACHE={};syncSelector();apply();}
      else setLang(value,true);
      closeRibbon();
    };
    return c;
  }
  ribbon.appendChild(chip('','Auto'));
  LANGS.forEach(function(k){ribbon.appendChild(chip(k,FLAGS[k]));});
  btn.onclick=function(){
    var open=ribbon.hidden;
    ribbon.hidden=!open;btn.setAttribute('aria-expanded',open?'true':'false');
    if(open){syncSelector();var active=ribbon.querySelector('.is-active');if(active)active.scrollIntoView({block:'nearest',inline:'center'});}
  };
  sel.addEventListener('keydown',function(ev){if(ev.key==='Escape'){closeRibbon();btn.focus();}});
  document.addEventListener('click',function(ev){if(!ribbon.hidden&&sel&&!sel.contains(ev.target))closeRibbon();});
  sel.appendChild(row);sel.appendChild(ribbon);
  document.body.insertBefore(sel,document.body.firstChild);
  var pt=parseFloat(window.getComputedStyle(document.body).paddingTop)||0;
  document.body.style.paddingTop=(pt+39)+'px';
  syncSelector();
}
window.addEventListener('languagechange',function(){if(!override){lang=desktop();CACHE={};apply();}});
window.addEventListener('message',function(ev){
  var d=ev&&ev.data;
  if(d&&d.type==='lenaos-language'&&!override){var c=norm(d.language);if(c){lang=c;CACHE={};apply();}}
});
window.lenaosI18n={get language(){return lang;},setLanguage:function(l: string){setLang(l,true);},translate:translate};
function init(){buildSelector();apply();
  if(window.MutationObserver&&document.body){
    new MutationObserver(function(m){
      if(applying)return;applying=true;
      m.forEach(function(x){
        if(x.type==='characterData')trText(x.target);
        else x.addedNodes.forEach(function(n){tr(n);});
      });
      applying=false;
    }).observe(document.body,{childList:true,subtree:true,characterData:true});
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();

