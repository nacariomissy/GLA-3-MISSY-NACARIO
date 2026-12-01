"use strict";

// ---------------Game settings -----------------
const ROWS = 6;
const COLS = 3;
const WIN_LENGTH = 3;

const COLORS = [
    { name: "Chocolate", value: "#6b4f3a" },
    { name: "Sand",      value: "#d9c7a3" },
    { name: "Caramel",   value: "#a67c52" },
    { name: "Charcoal",  value: "#4a4a4a" },
    { name: "Taupe",     value: "#b5a58c" },
    { name: "Cream",     value: "#e8dcc4" }
];
// ----------------Page elements ----------------------
const setupScreen = document.getElementById("setup");
const gameScreen = document.getElementById("game");
const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");

const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const changePlayersBtn = document.getElementById("changePlayersBtn");

const nameInputs = { 1: document.getElementById("name1"), 2: document.getElementById("name2") };
const swatchBoxes = { 1: document.getElementById("swatches1"), 2: document.getElementById("swatches2") };

// --------------Game state --------------
const players = {
    1: { name: "Player 1", color: COLORS[0].value },
    2: { name: "Player 2", color: COLORS[1].value }
};
const scores = { 1: 0, 2: 0, draws: 0 };

let board = [];            
let currentPlayer = 1;
let startingPlayer = 1;    
let gameOver = false;
let isDropping = false;    
let hoveredCol = null;     

// ----------------Setup screen --------------

// Draws the color circles for both players.
// A color the other player already picked is disabled.
function renderSwatches() {
    for (const p of [1, 2]) {
        const other = otherPlayer(p);
        const box = swatchBoxes[p];
        box.innerHTML = "";

        COLORS.forEach(function (color) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "swatch";
            btn.style.background = color.value;
            btn.title = color.name;
            btn.setAttribute("aria-label", color.name);

            if (players[p].color === color.value) {
                btn.classList.add("selected");
            }
            if (players[other].color === color.value) {
                btn.disabled = true;
            }

            btn.addEventListener("click", function () {
                players[p].color = color.value;
                renderSwatches();
            });

            box.appendChild(btn);
        });
    }
}

function startGame() {
    // Use the typed name, or a default name if the box is empty
    players[1].name = nameInputs[1].value.trim() || "Player 1";
    players[2].name = nameInputs[2].value.trim() || "Player 2";

    scores[1] = 0;
    scores[2] = 0;
    scores.draws = 0;
    startingPlayer = 1;

    setupScreen.classList.add("hidden");
    gameScreen.classList.remove("hidden");

    setupScoreCards();
    updateScores();
    newRound();
}

function showSetup() {
    gameScreen.classList.add("hidden");
    setupScreen.classList.remove("hidden");
    renderSwatches();
}

// ------------Building the board ------------------

function newRound() {
    // Create an empty 6 x 3 grid
    board = [];
    for (let row = 0; row < ROWS; row++) {
        board.push(new Array(COLS).fill(0));
    }

    currentPlayer = startingPlayer;
    gameOver = false;
    isDropping = false;

    buildBoard();
    updateTurnDisplay();
}

function buildBoard() {
    boardEl.innerHTML = "";
    boardEl.classList.remove("finished", "has-winner");

    for (let col = 0; col < COLS; col++) {
        const columnEl = document.createElement("button");
        columnEl.type = "button";
        columnEl.className = "column";
        columnEl.setAttribute("aria-label", "Drop a disc in column " + (col + 1));

        for (let row = 0; row < ROWS; row++) {
            const cell = document.createElement("span");
            cell.className = "cell";
            columnEl.appendChild(cell);
        }

        columnEl.addEventListener("click", function () { dropDisc(col); });

        // Show a preview of where the disc will land
        columnEl.addEventListener("mouseenter", function () { hoveredCol = col; showGhost(); });
        columnEl.addEventListener("mouseleave", function () { hoveredCol = null; clearGhost(); });
        columnEl.addEventListener("focus", function () { hoveredCol = col; showGhost(); });
        columnEl.addEventListener("blur", function () { hoveredCol = null; clearGhost(); });

        boardEl.appendChild(columnEl);
    }
}

function getCell(row, col) {
    return boardEl.children[col].children[row];
}

// -------------Playing a move --------------------

// Returns the lowest empty row in a column, or -1 if the column is full
function findLowestEmptyRow(col) {
    for (let row = ROWS - 1; row >= 0; row--) {
        if (board[row][col] === 0) {
            return row;
        }
    }
    return -1;
}

function dropDisc(col) {
    if (gameOver || isDropping) {
        return;
    }

    const row = findLowestEmptyRow(col);
    if (row === -1) {
        shakeColumn(col);   // column is full
        return;
    }

    board[row][col] = currentPlayer;
    isDropping = true;
    clearGhost();

    // Create the disc and animate it falling from above the column
    const cell = getCell(row, col);
    const disc = document.createElement("span");
    disc.className = "disc";
    disc.style.setProperty("--disc-color", players[currentPlayer].color);

    const fallDistance = cell.offsetTop + cell.offsetHeight;   // in pixels
    disc.style.setProperty("--fall-distance", "-" + fallDistance + "px");
    disc.style.setProperty("--fall-time", (0.3 + row * 0.06) + "s");

    disc.addEventListener("animationend", function () {
        finishMove(row, col);
    }, { once: true });

    cell.appendChild(disc);
}

// Runs after the disc has finished falling
function finishMove(row, col) {
    isDropping = false;

    const winningCells = getWinningCells(row, col);

    if (winningCells) {
        gameOver = true;
        winningCells.forEach(function (pos) {
            getCell(pos[0], pos[1]).querySelector(".disc").classList.add("win");
        });
        boardEl.classList.add("finished", "has-winner");

        scores[currentPlayer]++;
        updateScores();
        setActiveCard(null);
        setStatus(players[currentPlayer].name + " wins! 💖", players[currentPlayer].color);
        return;
    }

    if (isBoardFull()) {
        gameOver = true;
        boardEl.classList.add("finished");
        scores.draws++;
        updateScores();
        setActiveCard(null);
        setStatus("It's a draw! The board is full.", null);
        return;
    }

    currentPlayer = otherPlayer(currentPlayer);
    updateTurnDisplay();
    showGhost();
}

// -------------Checking for a winner ------------

// Looks in 4 directions from the disc that was just played.
// Returns the list of winning cells, or null if there is no win.
function getWinningCells(row, col) {
    const player = board[row][col];
    const directions = [
        [0, 1],   // horizontal
        [1, 0],   // vertical
        [1, 1],   // diagonal  \
        [1, -1]   // diagonal  /
    ];

    for (const dir of directions) {
        const dr = dir[0];
        const dc = dir[1];
        const cells = [[row, col]];

        // Count matching discs going one way...
        let r = row + dr;
        let c = col + dc;
        while (isInside(r, c) && board[r][c] === player) {
            cells.push([r, c]);
            r += dr;
            c += dc;
        }

        // ...and then the opposite way
        r = row - dr;
        c = col - dc;
        while (isInside(r, c) && board[r][c] === player) {
            cells.push([r, c]);
            r -= dr;
            c -= dc;
        }

        if (cells.length >= WIN_LENGTH) {
            return cells;
        }
    }
    return null;
}

function isInside(row, col) {
    return row >= 0 && row < ROWS && col >= 0 && col < COLS;
}

function isBoardFull() {
    // If the top row has no empty spots, the whole board is full
    return board[0].every(function (value) { return value !== 0; });
}

// ---------Display helpers -------------

function otherPlayer(p) {
    return p === 1 ? 2 : 1;
}

function setStatus(text, color) {
    statusEl.innerHTML = "";
    if (color) {
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.style.background = color;
        statusEl.appendChild(dot);
    }
    const label = document.createElement("span");
    label.textContent = text;   // textContent keeps typed names safe
    statusEl.appendChild(label);
}

function updateTurnDisplay() {
    const player = players[currentPlayer];
    setStatus(player.name + "'s turn", player.color);
    boardEl.style.setProperty("--current-color", player.color);
    setActiveCard(currentPlayer);
}

function setupScoreCards() {
    for (const p of [1, 2]) {
        document.getElementById("label" + p).textContent = players[p].name;
        document.getElementById("dot" + p).style.background = players[p].color;
        document.getElementById("card" + p).style.setProperty("--player-color", players[p].color);
    }
}

function setActiveCard(p) {
    document.getElementById("card1").classList.toggle("active", p === 1);
    document.getElementById("card2").classList.toggle("active", p === 2);
}

function updateScores() {
    document.getElementById("score1").textContent = scores[1];
    document.getElementById("score2").textContent = scores[2];
    document.getElementById("scoreDraws").textContent = scores.draws;
}

function showGhost() {
    clearGhost();
    if (hoveredCol === null || gameOver || isDropping) {
        return;
    }
    const row = findLowestEmptyRow(hoveredCol);
    if (row !== -1) {
        getCell(row, hoveredCol).classList.add("ghost");
    }
}

function clearGhost() {
    boardEl.querySelectorAll(".ghost").forEach(function (cell) {
        cell.classList.remove("ghost");
    });
}

function shakeColumn(col) {
    const columnEl = boardEl.children[col];
    columnEl.classList.remove("shake");
    void columnEl.offsetWidth;   // restarts the animation if clicked again quickly
    columnEl.classList.add("shake");
    columnEl.addEventListener("animationend", function () {
        columnEl.classList.remove("shake");
    }, { once: true });
}

// --------Buttons ----------

startBtn.addEventListener("click", startGame);

restartBtn.addEventListener("click", function () {
    startingPlayer = otherPlayer(startingPlayer);   // take turns going first
    newRound();
    if (hoveredCol !== null) {
        showGhost();
    }
});

changePlayersBtn.addEventListener("click", showSetup);

// Draw the color choices when the page first loads
renderSwatches();