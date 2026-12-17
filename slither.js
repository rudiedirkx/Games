"use strict";

class SlitherRoundedCorner extends Coords2D {
	static SIZE = 0.2;

	constructor(C, conn1, conn2) {
		super(C.x, C.y);
		if (conn1.orient == 'ver') {
			this.ver = conn1;
			this.hor = conn2;
		}
		else {
			this.ver = conn2;
			this.hor = conn1;
		}
	}

	get center() {
		const dx = this.ver.x == this.hor.x ? +SlitherRoundedCorner.SIZE : -SlitherRoundedCorner.SIZE;
		const dy = this.ver.y == this.hor.y ? +SlitherRoundedCorner.SIZE : -SlitherRoundedCorner.SIZE;
		return new Coords2D(this.ver.x + dx, this.hor.y + dy);
	}

	get startAngle() {
		if (this.ver.x == this.hor.x) {
			return this.ver.y == this.hor.y ? 0.5 : 0.25;
		}

		return this.ver.y == this.hor.y ? 0.75 : 0.0;
	}
}

class SlitherConnector extends Coords2D {
	static ENABLED_HOR = 1;
	static ENABLED_VER = 2;
	static DISABLED_HOR = 4;
	static DISABLED_VER = 8;

	static key(orient, x, y) {
		return orient + ':' + x + ',' + y;
	}

	get key() {
		return SlitherConnector.key(this.orient, this.x, this.y);
	}

	constructor(x, y, orient) {
		super(x, y);
		this.orient = orient;
	}

	touchesPoint(C) {
		return this.from.equal(C) || this.to.equal(C);
	}

	get center() {
		return this.orient == 'hor' ? new Coords2D(this.x + 0.5, this.y) : new Coords2D(this.x, this.y + 0.5);
	}

	get from() {
		return new Coords2D(this.x, this.y);
	}

	get to() {
		return this.orient == 'hor' ? new Coords2D(this.x + 1, this.y) : new Coords2D(this.x, this.y + 1);
	}

	get fromTrimmed() {
		return this.orient == 'hor' ? new Coords2D(this.x + SlitherRoundedCorner.SIZE, this.y) : new Coords2D(this.x, this.y + SlitherRoundedCorner.SIZE);
	}

	get toTrimmed() {
		return this.orient == 'hor' ? new Coords2D(this.x + 1 - SlitherRoundedCorner.SIZE, this.y) : new Coords2D(this.x, this.y + 1 - SlitherRoundedCorner.SIZE);
	}

	get enabledBits() {
		return this.orient == 'hor' ? SlitherConnector.ENABLED_HOR : SlitherConnector.ENABLED_VER;
	}

	get disabledBits() {
		return this.orient == 'hor' ? SlitherConnector.DISABLED_HOR : SlitherConnector.DISABLED_VER;
	}

	static fromPoints(a, b) {
		if (a.x == b.x) {
			return new SlitherConnector(a.x, Math.min(a.y, b.y), 'ver');
		}
		return new SlitherConnector(Math.min(a.x, b.x), a.y, 'hor');
	}
}

class SlitherCondition extends Coords2D {
	constructor(x, y, number) {
		super(x, y);
		this.number = number;
	}
}

class Slither extends CanvasGame {

	static LEVELS = [];

	static OFFSET = 20;
	static WHITESPACE = 3;
	static SQUARE = 60;

	static CREATE_ATTEMPTS = 20;
	static BUILDER = 1;
	static MIN_COVERAGE = 0.8;

	reset() {
		super.reset();

		// this.paintingTiming = true;

		this.levelNum = 0;
		this.width = 0;
		this.height = 0;
		this.conditions = [];
		this.connectors = [];
		this.enableds = [];
		this.disableds = [];
		this.realLevel = false;
		this.cheatConns = new Set();
		this.hintConn = null;
		this.showingLoop = false;

		// Drawing cache
		this.roundedCorners = [];
	}

	scale(source) {
		if (source instanceof Coords2D) {
			return new Coords2D(this.scale(source.x), this.scale(source.y));
		}

		return Slither.OFFSET + source * Slither.SQUARE;
	}

	unscale(source) {
		if (source instanceof Coords2D) {
			source = source.multiply(this.canvas.width / this.canvas.offsetWidth);
			return new Coords2D(this.unscale(source.x), this.unscale(source.y));
		}

		return (source - Slither.OFFSET) / Slither.SQUARE;
	}

	getConnectionColor() {
		if (this.showingLoop) {
			return '#6af';
		}
		return this.m_bGameOver ? '#555' : '#888';
	}

	getConnectionWidth() {
		if (this.showingLoop) {
			return 4;
		}
		return 8;
	}

	drawContent() {
		this.roundedCorners = [];

		this.drawGrid();
		this.drawHintHighlight();
		this.drawEnableds();
		this.drawRoundedCorners();
		this.drawDots();
		this.drawNumbers();

		// this.drawConnectorCenters();
	}

	drawHintHighlight() {
		if (!this.hintConn) {
			return;
		}
		const from = this.scale(this.hintConn.from);
		const to = this.scale(this.hintConn.to);
		this.drawLine(from, to, {color: 'rgba(255, 140, 0, 0.2)', width: 20});
	}

	drawConnectorCenters() {
		this.connectors.forEach(C => this.drawDot(this.scale(C.center)));
	}

	drawGrid() {
		const right = this.scale(this.width);
		const bottom = this.scale(this.height);

		// for (let i = 0; i <= this.height; i++) {
		// 	const y = this.scale(i);
		// 	this.drawGridLine(new Coords2D(Slither.WHITESPACE, y), new Coords2D(Slither.OFFSET, y));
		// 	this.drawGridLine(new Coords2D(right, y), new Coords2D(this.canvas.width - Slither.WHITESPACE, y));
		// }

		// for (let i = 0; i <= this.width; i++) {
		// 	const x = this.scale(i);
		// 	this.drawGridLine(new Coords2D(x, Slither.WHITESPACE), new Coords2D(x, Slither.OFFSET));
		// 	this.drawGridLine(new Coords2D(x, bottom), new Coords2D(x, this.canvas.height - Slither.WHITESPACE));
		// }

		this.connectors.forEach(conn => {
			if (!this.disableds.includes(conn)) {
				this.drawGridLine(this.scale(conn.from), this.scale(conn.to));
			}
		});
	}

	drawGridLine(from, to) {
		this.drawLine(from, to, {color: '#fff', width: 1});
	}

	drawEnableds() {
		this.enableds.forEach(conn => this.drawConnectionStraight(conn));
	}

	drawConnectionStraight(conn) {
		const color = this.getConnectionColor();
		let to = conn.to;
		const toConnections = this.getConnections(to, conn);
		if (toConnections.length == 1 && toConnections[0].orient != conn.orient) {
			this.roundedCorners.push(new SlitherRoundedCorner(to, conn, toConnections[0]));
			to = conn.toTrimmed;
		}

		let from = conn.from;
		const fromConnections = this.getConnections(from, conn);
		if (fromConnections.length == 1 && fromConnections[0].orient != conn.orient) {
			this.roundedCorners.push(new SlitherRoundedCorner(from, conn, fromConnections[0]));
			from = conn.fromTrimmed;
		}

		const width = this.getConnectionWidth();
		this.drawLine(this.scale(from), this.scale(to), {color, width});
	}

	drawRoundedCorners() {
		const color = this.getConnectionColor();

		this.ctx.strokeStyle = color;
		this.ctx.lineWidth = this.getConnectionWidth();

		this.roundedCorners.forEach(corner => {
			const C = this.scale(corner.center);
			const A = corner.startAngle * 2 * Math.PI;
			this.ctx.beginPath();
			this.ctx.arc(C.x, C.y, SlitherRoundedCorner.SIZE * Slither.SQUARE, A, A + Math.PI/2);
			this.ctx.stroke();

			// this.drawCircle(C, SlitherRoundedCorner.SIZE * Slither.SQUARE, {width: 8, color});
		});
	}

	drawDots() {
		const color = this.showingLoop ? '#888' : this.getConnectionColor();
		for (var y = 0; y <= this.height; y++) {
			for (var x = 0; x <= this.width; x++) {
				const C = new Coords2D(x, y);
				if (!this.roundedCorners.some(corner => corner.equal(C))) {
					this.drawDot(this.scale(C), {color, radius: 4});
				}
			}
		}
	}

	drawNumbers() {
		this.ctx.textAlign = 'center';
		this.ctx.textBaseline = 'middle';
		this.conditions.forEach(cond => {
			const C = this.scale(cond.add(new Coords2D(0.5, 0.5)));
			const done = this.showingLoop ? cond.number == 0 : this.countConnections(cond) == cond.number;
			const color = done ? 'white' : 'black';
			this.drawText(C, cond.number, {size: 35, color});
		});
	}

	getConnections(C, notConn) {
		return this.enableds.filter(conn => {
			return conn != notConn && conn.touchesPoint(C);
		});
	}

	countConnections(C) {
		let num = 0;
		for (let conn of this.enableds) {
			if (conn.equal(C)) {
				num++;
			}
			else if (conn.x == C.x && conn.y == C.y + 1 && conn.orient == 'hor') {
				num++;
			}
			else if (conn.y == C.y && conn.x == C.x + 1 && conn.orient == 'ver') {
				num++;
			}
		}

		return num;
	}

	findSlither() {
		const start = this.enableds[0];
		let conn = start;
		let point = conn.from;
		const path = [conn];
		for ( let i = 0; i < 200; i++ ) {
			const nextConn = this.findSlitherNext(point, conn);
			if (nextConn === start) {
				return path;
			}

			if (!nextConn) {
				return null;
			}

			point = point.equal(nextConn.from) ? nextConn.to : nextConn.from;
			conn = nextConn;
			path.push(nextConn);
		}

		return path;
	}

	findSlitherNext(fromPoint, notConn) {
		const touchings = this.getConnections(fromPoint, notConn);
		if (touchings.length == 1) {
			return touchings[0];
		}
	}

	haveWon() {
		if (!this.conditions.every(cond => this.countConnections(cond) == cond.number)) {
			return false;
		}

		const slither = this.findSlither();
		return slither && slither.length == this.enableds.length;
	}

	getLevelInt() {
		const [difc, n] = this.levelNum.split('-');
		const difcMult = Object.keys(Slither.LEVELS).indexOf(difc) * 200;
		return difcMult + parseInt(n) + 1;
	}

	getScore() {
		const score = {
			time: this.getTime(),
			moves: this.enableds.length,
			level: 0,
		};
		if (this.realLevel) {
			score.level = this.getLevelInt();
		}
		else {
			score.size = this.width;
		}
		return score;
	}

	quickSave() {
		localStorage.setItem('slitherQuickSave', this.quickLevelId() + '-' + this.exportBoard());
		this.updateIndicators();
	}

	quickLoad() {
		const saved = this.getQuickSaved();
		if (!saved) {
			this.updateIndicators();
			return;
		}
		this.restart();
		this.importBoard(saved[1]);
	}

	getAutoSaved() {
		const saved = this.readSaved('slitherAutoSave');
		if (!saved) {
			return null;
		}
		const map = this.savedMap(saved[0]);
		if (!this.boardFitsMap(map, saved[1])) {
			localStorage.removeItem('slitherAutoSave');
			return null;
		}
		return saved;
	}

	autoSave() {
		localStorage.setItem('slitherAutoSave', this.quickLevelId() + '-' + this.exportBoard());
	}

	clearOwnAutoSave() {
		const saved = this.getAutoSaved();
		if (saved && saved[0] === this.quickLevelId()) {
			localStorage.removeItem('slitherAutoSave');
		}
	}

	savedMap(lvl) {
		if (lvl.startsWith('gen-')) {
			return this.readGeneratedMap();
		}
		return this.getLevel(lvl);
	}

	readGeneratedMap() {
		const raw = localStorage.getItem('slitherGenerated');
		if (!raw) {
			return null;
		}
		return raw.split(',');
	}

	getQuickSaved() {
		const saved = this.readSaved('slitherQuickSave');
		if (!saved) {
			return null;
		}
		const sameLevel = saved[0] === this.quickLevelId();
		if (!sameLevel || !this.boardFitsMap(this.currentMap(), saved[1])) {
			localStorage.removeItem('slitherQuickSave');
			return null;
		}
		return saved;
	}

	quickLevelId() {
		if (this.realLevel) {
			return this.levelNum;
		}
		return 'gen-' + this.width;
	}

	currentMap() {
		if (this.realLevel) {
			return this.getLevel(this.levelNum);
		}
		return this.generatedMap;
	}

	readSaved(key) {
		const saved = localStorage.getItem(key);
		if (!saved) {
			return null;
		}
		const parts = saved.split('-');
		if (parts.length !== 3 || !/^[A-P]*$/.test(parts[2])) {
			localStorage.removeItem(key);
			return null;
		}
		const lvl = parts[0] + '-' + parts[1];
		return [lvl, parts[2]];
	}

	boardFitsMap(map, board) {
		if (!map) {
			return false;
		}
		const lengths = map.map(row => row.length);
		const width = Math.max(...lengths);
		const height = map.length;
		const expected = (width + 1) * (height + 1) - 1;
		return board.length === expected;
	}

	loadFromSaved() {
		const saved = this.getAutoSaved();
		if (!saved) return false;

		const [lvl, board] = saved;
		if (lvl.startsWith('gen-')) {
			this.loadGenerated(this.readGeneratedMap());
			this.importBoard(board);
			return true;
		}
		return this.loadLevel(lvl);
	}

	levelOrder() {
		const ids = [];
		for (const difc of Object.keys(Slither.LEVELS)) {
			const levels = Slither.LEVELS[difc];
			for (let n = 0; n < levels.length; n++) {
				ids.push(difc + '-' + n);
			}
		}
		return ids;
	}

	parseCompleted() {
		const groups = {};
		const raw = localStorage.getItem('slitherCompleted') || '';
		for (const part of raw.split(',')) {
			const dash = part.indexOf('-');
			if (dash < 0) {
				continue;
			}
			const difc = part.slice(0, dash);
			const digits = part.slice(dash + 1);
			const set = new Set();
			for (let i = 0; i + 2 <= digits.length; i += 2) {
				set.add(parseInt(digits.slice(i, i + 2), 10));
			}
			groups[difc] = set;
		}
		return groups;
	}

	writeCompleted(groups) {
		const parts = [];
		for (const difc of Object.keys(Slither.LEVELS)) {
			const set = groups[difc];
			if (!set || set.size === 0) {
				continue;
			}
			const nums = [...set].sort((a, b) => a - b);
			let digits = '';
			for (const n of nums) {
				digits += String(n).padStart(2, '0');
			}
			parts.push(difc + '-' + digits);
		}
		localStorage.setItem('slitherCompleted', parts.join(','));
	}

	markCompleted() {
		const parts = this.levelNum.split('-');
		const difc = parts[0];
		const n = parseInt(parts[1], 10);
		if (isNaN(n)) {
			return;
		}

		const groups = this.parseCompleted();
		if (!groups[difc]) {
			groups[difc] = new Set();
		}
		groups[difc].add(n);
		this.writeCompleted(groups);
	}

	resumeLevel() {
		const order = this.levelOrder();
		const groups = this.parseCompleted();
		const lastIndex = order.length - 1;

		const done = [];
		for (const id of order) {
			const parts = id.split('-');
			const difc = parts[0];
			const n = parseInt(parts[1], 10);
			const set = groups[difc];
			done.push(set ? set.has(n) : false);
		}

		let highest = -1;
		for (let i = 0; i < done.length; i++) {
			if (done[i]) {
				highest = i;
			}
		}

		if (highest < 0) {
			return order[0];
		}
		if (highest < lastIndex) {
			return order[highest + 1];
		}

		let runStart = highest;
		while (runStart > 0 && done[runStart - 1]) {
			runStart--;
		}

		let prevEnd = -1;
		for (let i = 0; i < runStart; i++) {
			if (done[i]) {
				prevEnd = i;
			}
		}
		if (prevEnd < 0) {
			return order[0];
		}
		return order[prevEnd + 1];
	}

	loadLevel(lvl, trySaved = true) {
		const map = this.getLevel(lvl);
		if (!map) return false;

		this.loadMap(map);
		this.setLevelNum(lvl);
		this.realLevel = true;

		if (trySaved) {
			const saved = this.getAutoSaved();
			if (saved && saved[0] == this.levelNum) {
				this.importBoard(saved[1]);
			}
		}

		this.changed = true;
		this.updateIndicators();

		return true;
	}

	updateIndicators() {
		$('#cheat').classList.toggle('cheating', this.m_bCheating);
		this.markGeneratedLevel();
		for (const button of $$('[data-level-nav]')) {
			button.disabled = !this.realLevel;
		}
		$('#load').disabled = !this.getQuickSaved();
	}

	markGeneratedLevel() {
		const select = $('#level');
		const old = select.querySelector('option[data-generated]');
		if (old) {
			old.remove();
		}
		if (this.realLevel) {
			return;
		}
		const option = document.createElement('option');
		option.dataset.generated = '1';
		option.value = '';
		option.textContent = 'generated ' + this.width + 'x' + this.height;
		select.prepend(option);
		select.value = '';
	}

	loadMap(map) {
		this.reset();

		this.width = Math.max(...map.map(row => row.length));
		this.height = map.length;

		$('#create-size').value = this.width;

		this.connectors = this.createConnectors();
		this.conditions = this.extractConditions(map);

		this.canvas.width = Slither.OFFSET * 2 + Slither.SQUARE * this.width;
		this.canvas.height = Slither.OFFSET * 2 + Slither.SQUARE * this.height;
	}

	createLevel(size) {
		// const size = 5 + parseInt(Math.random() * 8);
		let map;
		for (let attempt = 1; attempt <= Slither.CREATE_ATTEMPTS; attempt++) {
			const full = this.generateFullClues(size);
			map = SlitherSolver.dig(full, size, size);
			const fullyNumbered = map.join('') === full.join('');
console.log('create attempt', attempt, 'fullyNumbered', fullyNumbered);
			if (!fullyNumbered) {
				break;
			}
		}
		localStorage.removeItem('slitherQuickSave');
		localStorage.setItem('slitherGenerated', map.join(','));

		const clues = SlitherSolver.cluesFromMap(map, size, size);
		const deducer = new SlitherDeducer(clues, size, size);
		const solved = deducer.solves();
		const stats = deducer.stats;
console.log('solved', solved, 'rounds', stats.rounds, 'firstGuessAfter', stats.firstGuessAfter, 'guesses', stats.guesses, 'guessRounds', stats.guessRounds, 'maxGuessRounds', stats.maxGuessRounds);

		this.loadGenerated(map);
		this.autoSave();
		if ($('#create-debug').checked) {
			this.showBuiltLoop();
		}
	}

	showBuiltLoop() {
		const keys = new Set();
		for (const conn of this.builtLoop) {
			keys.add(conn.key);
		}
		for (const conn of this.connectors) {
			if (keys.has(conn.key)) {
				this.enableds.push(conn);
			}
		}
		this.showingLoop = true;
		this.m_bGameOver = true;
		this.changed = true;
	}

	generateFullClues(size) {
		let builder;
		if (Slither.BUILDER === 2) {
			builder = this.generateWithBuilder2(size);
		}
		else {
			builder = this.generateWithBuilder(size);
		}
		this.builtLoop = builder.makeConnections();
		return this.clueMap(this.builtLoop, size, size);
	}

	loadGenerated(map) {
		const lvl = this.levelNum;
		this.loadMap(map);
		this.levelNum = lvl;
		this.generatedMap = map;
		this.changed = true;
		this.updateIndicators();
	}

	restart() {
		const startedAt = this.m_iStartTime;
		if (this.realLevel) {
			this.loadLevel(this.levelNum, false);
		}
		else if (this.generatedMap) {
			this.loadGenerated(this.generatedMap);
		}
		this.resumeTime(startedAt);
	}

	resumeTime(startedAt) {
		if (!startedAt) {
			return;
		}
		this.startTime();
		this.m_iStartTime = startedAt;
	}

	generateWithBuilder(size) {
		let attempts = 0;
		let builder;
		while (attempts < 1000) {
			attempts++;
			builder = new SlitherBuilder(size, size);
			builder.randomStart();
			while (!builder.done) {
				builder.walk();
			}
			if (builder.success()) {
				break;
			}
		}
console.log('size', size, 'attempts', attempts);
		return builder;
	}

	generateWithBuilder2(size) {
		const builder = new SlitherBuilder2(size, size);
		const ok = builder.build();
console.log('size', size, 'backtracks', builder.backtracks, 'restarts', builder.restarts);
		return builder;
	}

	getLevel(lvl) {
		const [difc, n] = lvl.split('-');
		return Slither.LEVELS[difc] && Slither.LEVELS[difc][n];
	}

	getDistance(C1, C2) {
		return Math.sqrt(Math.pow(C1.x - C2.x, 2) + Math.pow(C1.y - C2.y, 2));
	}

	findConnector(C) {
		const U = this.unscale(C, false);
		let conn = this.connectors[0];
		let minDistance = this.getDistance(U, conn.center);
		for ( let i = 1; i < this.connectors.length; i++ ) {
			const distance = this.getDistance(U, this.connectors[i].center);
			if (distance < minDistance) {
				minDistance = distance;
				conn = this.connectors[i];
			}
		}

		return minDistance < 0.3 ? conn : null;
	}

	createConnectors() {
		const conns = [];
		for (var y = 0; y <= this.height; y++) {
			for (var x = 0; x <= this.width; x++) {
				if (x < this.width) {
					conns.push(new SlitherConnector(x, y, 'hor'));
				}
				if (y < this.height) {
					conns.push(new SlitherConnector(x, y, 'ver'));
				}
			}
		}

		return conns;
	}

	extractConditions(map) {
		const conditions = [];
		for (var y = 0; y < this.height; y++) {
			for (var x = 0; x < this.width; x++) {
				const n = (map[y] && map[y][x] || '').trim();
				if (n && !isNaN(parseInt(n))) {
					conditions.push(new SlitherCondition(x, y, parseInt(n)));
				}
			}
		}

		return conditions;
	}

	clueMap(connectors, width, height) {
		const present = new Set();
		connectors.forEach(conn => {
			present.add(conn.key);
		});

		const rows = [];
		for (let y = 0; y < height; y++) {
			let row = '';
			for (let x = 0; x < width; x++) {
				const edges = [
					SlitherConnector.key('hor', x, y),
					SlitherConnector.key('ver', x, y),
					SlitherConnector.key('hor', x, y + 1),
					SlitherConnector.key('ver', x + 1, y),
				];
				let n = 0;
				for (const key of edges) {
					if (present.has(key)) {
						n++;
					}
				}
				row += String(n);
			}
			rows.push(row);
		}

		return rows;
	}

	conditionsToMap() {
		const grid = [];
		for (let y = 0; y < this.height; y++) {
			grid.push(new Array(this.width).fill(' '));
		}
		for (const cond of this.conditions) {
			grid[cond.y][cond.x] = String(cond.number);
		}
		return grid.map(row => row.join(''));
	}


	cheat() {
		const map = this.conditionsToMap();
		const clues = SlitherSolver.cluesFromMap(map, this.width, this.height);
		const deducer = new SlitherDeducer(clues, this.width, this.height);
		const player = this.playerState(deducer);

		const hint = deducer.findHint(player);
console.log('cheat', hint);
		if (!hint) {
			return false;
		}

		const conn = this.connectorForEdge(deducer.model.edges[hint.edge]);
		if (!conn) {
			return false;
		}
		this.m_bCheating = true;
		this.setConnector(conn, hint.value);
		this.hintConn = conn;
		this.changed = true;
		this.updateIndicators();
		return true;
	}

	playerState(deducer) {
		const state = deducer.emptyState();
		for (const conn of this.enableds) {
			const id = deducer.edgeId(conn.orient, conn.x, conn.y);
			state[id] = 1;
		}
		for (const conn of this.disableds) {
			const id = deducer.edgeId(conn.orient, conn.x, conn.y);
			state[id] = 0;
		}
		return state;
	}

	connectorForEdge(edge) {
		for (const conn of this.connectors) {
			if (conn.key === edge.key) {
				return conn;
			}
		}
		return null;
	}

	setConnector(conn, value) {
		const isOn = this.enableds.includes(conn);
		const isOff = this.disableds.includes(conn);
		if (value === 1) {
			if (isOff) {
				this.toggleDisabled(conn, false);
			}
			if (!isOn) {
				this.toggleEnabled(conn, false);
			}
		}
		else {
			if (isOn) {
				this.toggleEnabled(conn, false);
			}
			if (!isOff) {
				this.toggleDisabled(conn, false);
			}
		}
		this.cheatConns.add(conn);
	}

	setLevelNum(lvl) {
		this.levelNum = lvl;
		$('#level').value = lvl;
	}

	toggleXabled(conn, inList, checkList, human = true) {
		if (this[checkList].includes(conn)) return false;

		const i = this[inList].indexOf(conn);
		if (i != -1) {
			this[inList].splice(i, 1);
		}
		else {
			this[inList].push(conn);
		}

		if (human) {
			this.cheatConns.delete(conn);
			this.hintConn = null;
			this.autoSave();
		}

		this.changed = true;
		return true;
	}

	toggleEnabled(conn, human = true) {
		this.toggleXabled(conn, 'enableds', 'disableds', human);
		this.startWinCheck(200).then(() => {
			if (this.m_bGameOver) {
				this.changed = true;
				this.clearOwnAutoSave();
				if (this.realLevel && !this.m_bCheating) {
					this.markCompleted();
					this.createGame();
					$('#level').value = this.levelNum;
				}
			}
		});
	}

	toggleDisabled(conn, human = true) {
		return this.toggleXabled(conn, 'disableds', 'enableds', human);
	}

	exportBoard() {
		const board = (new Array((this.width + 1) * (this.height + 1) - 1)).fill(0);

		this.enableds.forEach(conn => {
			if (this.cheatConns.has(conn)) {
				return;
			}
			const i = (this.width + 1) * conn.y + conn.x;
			board[i] += conn.enabledBits;
		});
		this.disableds.forEach(conn => {
			if (this.cheatConns.has(conn)) {
				return;
			}
			const i = (this.width + 1) * conn.y + conn.x;
			board[i] += conn.disabledBits;
		});

		return this.serializeBoard(board);
	}

	serializeBoard(board) {
		return board.map(int => String.fromCharCode(int + 65)).join('');
	}

	unserializeBoard(board) {
		return board.split('').map(x => x.charCodeAt(0) - 65);
	}

	importBoard(board) {
		board = this.unserializeBoard(board);

		const connsMap = {};
		this.connectors.forEach(conn => {
			const i = (this.width + 1) * conn.y + conn.x;
			connsMap[`${i}-${conn.orient}`] = conn;
		});

		board.forEach((bits, i) => {
			const hor = `${i}-hor`;
			const ver = `${i}-ver`;

			if (bits & SlitherConnector.ENABLED_HOR) {
				if (connsMap[hor]) this.enableds.push(connsMap[hor]);
			}
			else if (bits & SlitherConnector.DISABLED_HOR) {
				if (connsMap[hor]) this.disableds.push(connsMap[hor]);
			}

			if (bits & SlitherConnector.ENABLED_VER) {
				if (connsMap[ver]) this.enableds.push(connsMap[ver]);
			}
			else if (bits & SlitherConnector.DISABLED_VER) {
				if (connsMap[ver]) this.disableds.push(connsMap[ver]);
			}
		});
	}

	handleClick(C) {
		if (this.m_bGameOver) return;

		this.startTime();

		const conn = this.findConnector(C);
		if (conn) {
			this.toggleEnabled(conn);
		}
	}

	handleContextClick(C) {
		if (this.m_bGameOver) return;

		this.startTime();

		const conn = this.findConnector(C);
		if (conn && this.toggleDisabled(conn)) {
			if (this.disableds.includes(conn)) {
				this.disableZeroCells(conn);
			}
			this.flashCanvas();
		}
	}

	disableZeroCells(conn) {
		for (const cond of this.conditions) {
			if (cond.number !== 0) {
				continue;
			}
			const edges = this.cellConnectors(cond);
			if (!edges.includes(conn)) {
				continue;
			}
			for (const edge of edges) {
				if (!this.disableds.includes(edge)) {
					this.toggleDisabled(edge);
				}
			}
		}
	}

	cellConnectors(cell) {
		const keys = [
			SlitherConnector.key('hor', cell.x, cell.y),
			SlitherConnector.key('ver', cell.x, cell.y),
			SlitherConnector.key('hor', cell.x, cell.y + 1),
			SlitherConnector.key('ver', cell.x + 1, cell.y),
		];
		return this.connectors.filter(conn => keys.includes(conn.key));
	}

	listenControls() {
		this.listenClick();
		this.listenContextClick();

		$('#level').on('change', e => {
			this.loadLevel(e.target.value);
		});
		$$('[data-level-nav]').on('click', e => {
			const D = parseInt(e.target.data('level-nav'));
			const options = $$('#level option');
			const curIndex = options.findIndex(opt => opt.value == this.levelNum);
			if (options[curIndex + D]) {
				this.loadLevel(options[curIndex + D].value);
			}
		});

		$('#save').on('click', e => {
			this.quickSave();
		});
		$('#load').on('click', e => {
			this.quickLoad();
		});

		$('#restart').on('click', e => {
			this.restart();
		});

		$('#create').on('click', e => {
			console.time('createLevel');
			this.createLevel(parseInt($('#create-size').value));
			console.timeEnd('createLevel');
		});

		$('#cheat').on('click', e => {
			this.cheat();
		});
	}

	listenContextClick() {
		this.canvas.on('contextmenu', e => {
			e.preventDefault();
			this.handleContextClick(e.subjectXY);
		});
	}

	flashCanvas() {
		this.canvas.classList.add('flash');
		clearTimeout(this.flashTimer);
		this.flashTimer = setTimeout(() => {
			this.canvas.classList.remove('flash');
		}, 150);
	}

	createGame() {
		const done = this.parseCompleted();
		const html = Object.keys(Slither.LEVELS).map(difc => {
			const T = Slither.LEVELS[difc].length;
			const set = done[difc];
			return `<optgroup label="${difc}">` + Slither.LEVELS[difc].map((x, n) => {
				const mark = set && set.has(n) ? ' ✓' : '';
				return `<option value="${difc}-${n}">${difc} ${n+1} / ${T}${mark}</option>`;
			}).join('') + '</optgroup>';
		}).join('');
		$('#level').setHTML(html);
	}

}

class SlitherBuilder {
	static minPoints(width, height) {
		return Slither.MIN_COVERAGE * (width + 1) * (height + 1);
	}

	constructor(width, height) {
		this.width = width;
		this.height = height;
		this.minPoints = SlitherBuilder.minPoints(this.width, this.height);

		this.start = null;
		this.path = [];
		this.pos = null;
		this.options = [];
		this.visited = [];
		this.done = false;
		this.stepsForward = 0;
		this.stepsBackward = 0;
	}

	randomStart() {
		this.moveForward(this.start = new Coords2D(
			Math.floor(Math.random() * (this.width + 1)),
			Math.floor(Math.random() * (this.height + 1))
		));
	}

	moveForward(C) {
		this.stepsForward++;

		this.path.push(C);
		this.moved();
		this.done = (this.stepsForward > 1 && this.start.equal(C)) || this.visited.some(V => V.equal(C));
		if (!this.done && this.path.length > 1) {
			this.visited.push(C);
		}
	}

	moveBackward() {
		this.stepsBackward++;

		this.path.pop();
		this.done = this.path.length == 0;
		if (!this.done) this.moved();
	}

	moved() {
		const C = this.path[this.path.length-1];
		this.pos = C;
		this.options = Coords2D.dir4Coords.map(D => C.add(D)).filter(neig => {
			if (!this.inside(neig)) return false;
			if (this.path.length >= this.minPoints && this.start.equal(neig)) return true;
			if (!this.path.some(P => P.equal(neig))) return true;
			return false;
		});
	}

	inside(C) {
		return C.x >= 0 && C.x <= this.width && C.y >= 0 && C.y <= this.height;
	}

	walk() {
		if (this.options.length) {
			this.moveForward(this.options[parseInt(Math.random() * this.options.length)])
		}
		else {
			while (this.options.length < 2 && !this.done) {
				this.moveBackward();
			}
			if (this.stepsBackward > this.minPoints * 2) {
				this.done = true;
			}
			if (!this.done) {
				this.options = this.options.filter(O => !this.visited.some(V => V.equal(O)));
				// this.visited = [];
			}
		}
	}

	success() {
		if (this.path.length < this.minPoints) return false;
		if (!this.start.equal(this.path[this.path.length-1])) return false;

		const xs = this.path.map(C => C.x);
		const ys = this.path.map(C => C.y);
		if (Math.min(...xs) > 0 || Math.max(...xs) < this.width) return false;
		if (Math.min(...ys) > 0 || Math.max(...ys) < this.height) return false;

		return true;
	}

	makeConnections() {
		const conns = [];
		for ( let i = 1; i < this.path.length; i++ ) {
			const from = this.path[i-1];
			const to = this.path[i];
			conns.push(SlitherConnector.fromPoints(from, to));
		}
		return conns;
	}
}

class SlitherBuilder2 {
	constructor(width, height) {
		this.width = width;
		this.height = height;
		this.cols = width + 1;
		this.rows = height + 1;
		this.minPoints = SlitherBuilder.minPoints(this.width, this.height);

		this.start = null;
		this.path = [];
		this.visited = [];
		this.forward = 0;
		this.backtracks = 0;
		this.restarts = 0;
	}

	build(maxBacktracks) {
		const dotCount = this.cols * this.rows;

		if (maxBacktracks == null) {
			maxBacktracks = 1000 * dotCount;
		}

		this.maxBacktracks = maxBacktracks;

		let restarts = 0;
		while (restarts <= 50) {
			this.resetState();

			const sx = Math.floor(Math.random() * this.cols);
			const sy = Math.floor(Math.random() * this.rows);
			this.start = new Coords2D(sx, sy);
			this.visited[sx][sy] = true;
			this.path.push(this.start);

			if (this.extend(this.start)) {
				this.restarts = restarts;
				return true;
			}

			restarts++;
		}

		this.restarts = restarts;
		return false;
	}

	resetState() {
		this.visited = [];
		for (let x = 0; x < this.cols; x++) {
			const col = new Array(this.rows).fill(false);
			this.visited.push(col);
		}
		this.path = [];
		this.forward = 0;
		this.backtracks = 0;
	}

	shuffled(list) {
		const out = list.slice();
		for (let i = out.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			const t = out[i];
			out[i] = out[j];
			out[j] = t;
		}
		return out;
	}

	inside(C) {
		if (C.x < 0 || C.x >= this.cols) {
			return false;
		}
		if (C.y < 0 || C.y >= this.rows) {
			return false;
		}
		return true;
	}

	extend(cur) {
		if (this.backtracks > this.maxBacktracks) {
			return false;
		}

		const dirs = this.shuffled(Coords2D.dir4Coords);
		for (const d of dirs) {
			const nb = cur.add(d);

			if (!this.inside(nb)) {
				continue;
			}

			if (this.start.equal(nb)) {
				if (this.success()) {
					return true;
				}
				continue;
			}

			if (this.visited[nb.x][nb.y]) {
				continue;
			}

			this.visited[nb.x][nb.y] = true;
			this.path.push(nb);
			this.forward++;

			if (this.extend(nb)) {
				return true;
			}

			this.path.pop();
			this.visited[nb.x][nb.y] = false;
			this.backtracks++;
		}

		return false;
	}

	success() {
		if (this.path.length < this.minPoints) {
			return false;
		}

		const xs = this.path.map(C => C.x);
		const ys = this.path.map(C => C.y);
		if (Math.min(...xs) > 0 || Math.max(...xs) < this.width) {
			return false;
		}
		if (Math.min(...ys) > 0 || Math.max(...ys) < this.height) {
			return false;
		}

		return true;
	}

	makeConnections() {
		const conns = [];
		for (let i = 1; i < this.path.length; i++) {
			const from = this.path[i - 1];
			const to = this.path[i];
			conns.push(SlitherConnector.fromPoints(from, to));
		}

		const first = this.path[0];
		const last = this.path[this.path.length - 1];
		conns.push(SlitherConnector.fromPoints(last, first));

		return conns;
	}
}

class SlitherSolver {
	static MAX_GUESS_ROUNDS = 8;

	static buildModel(width, height) {
		const edges = [];
		const edgeIndex = {};

		function vertexId(x, y) {
			return y * (width + 1) + x;
		}
		function cellId(x, y) {
			return y * width + x;
		}
		function addEdge(type, x, y, v1, v2, cells) {
			const id = edges.length;
			const key = SlitherConnector.key(type, x, y);
			edgeIndex[key] = id;
			edges.push({ id, key, type, x, y, v1, v2, cells });
		}

		for (let y = 0; y <= height; y++) {
			for (let x = 0; x < width; x++) {
				const cells = [];
				if (y - 1 >= 0) {
					cells.push(cellId(x, y - 1));
				}
				if (y <= height - 1) {
					cells.push(cellId(x, y));
				}
				addEdge('hor', x, y, vertexId(x, y), vertexId(x + 1, y), cells);
			}
		}
		for (let y = 0; y < height; y++) {
			for (let x = 0; x <= width; x++) {
				const cells = [];
				if (x - 1 >= 0) {
					cells.push(cellId(x - 1, y));
				}
				if (x <= width - 1) {
					cells.push(cellId(x, y));
				}
				addEdge('ver', x, y, vertexId(x, y), vertexId(x, y + 1), cells);
			}
		}

		return {
			width,
			height,
			edges,
			edgeIndex,
			vertexCount: (width + 1) * (height + 1),
			cellCount: width * height,
		};
	}

	static cluesFromMap(map, width, height) {
		const clues = new Array(width * height).fill(null);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const row = map[y] || '';
				const ch = row[x];
				if (ch == null) {
					continue;
				}
				const trimmed = ch.trim();
				if (trimmed === '') {
					continue;
				}
				const n = parseInt(trimmed, 10);
				if (!isNaN(n)) {
					clues[y * width + x] = n;
				}
			}
		}
		return clues;
	}

	static shuffle(a) {
		for (let i = a.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			const t = a[i];
			a[i] = a[j];
			a[j] = t;
		}
		return a;
	}

	static dig(fullClueRows, width, height) {
		const grid = fullClueRows.map(row => row.split(''));
		const cells = [];
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				cells.push([x, y]);
			}
		}
		SlitherSolver.shuffle(cells);

		for (const cell of cells) {
			const x = cell[0];
			const y = cell[1];
			if (grid[y][x] === ' ') {
				continue;
			}

			const saved = grid[y][x];
			grid[y][x] = ' ';

			const map = grid.map(row => row.join(''));
			const clues = SlitherSolver.cluesFromMap(map, width, height);
			const deducer = new SlitherDeducer(clues, width, height);

			const solved = deducer.solves();
			const tooHard = deducer.stats.maxGuessRounds > SlitherSolver.MAX_GUESS_ROUNDS;
			const guessFirst = deducer.stats.firstGuessAfter === 0;
			if (!solved || tooHard || guessFirst) {
				grid[y][x] = saved;
			}
		}

		return grid.map(row => row.join(''));
	}
}

class SlitherDeducer {
	constructor(clues, width, height) {
		this.width = width;
		this.height = height;
		this.clues = clues;
		this.model = SlitherSolver.buildModel(width, height);

		this.vertexEdges = [];
		for (let v = 0; v < this.model.vertexCount; v++) {
			this.vertexEdges.push([]);
		}
		this.cellEdges = [];
		for (let c = 0; c < this.model.cellCount; c++) {
			this.cellEdges.push([]);
		}
		for (const e of this.model.edges) {
			this.vertexEdges[e.v1].push(e.id);
			this.vertexEdges[e.v2].push(e.id);
			for (const c of e.cells) {
				this.cellEdges[c].push(e.id);
			}
		}

		this.positionOrder = this.makePositionOrder();
	}

	edgeMid(e) {
		if (e.type === 'hor') {
			return { x: e.x + 0.5, y: e.y };
		}
		return { x: e.x, y: e.y + 0.5 };
	}

	makePositionOrder() {
		const mids = this.model.edges.map(e => this.edgeMid(e));
		const ids = this.model.edges.map(e => e.id);
		ids.sort((a, b) => {
			if (mids[a].y !== mids[b].y) {
				return mids[a].y - mids[b].y;
			}
			return mids[a].x - mids[b].x;
		});
		return ids;
	}

	emptyState() {
		const state = new Int8Array(this.model.edges.length);
		state.fill(-1);
		return state;
	}

	edgeId(orient, x, y) {
		return this.model.edgeIndex[SlitherConnector.key(orient, x, y)];
	}

	findHint(player) {
		const next = player.slice();
		const changed = this.round(player, next);
		if (changed === null) {
			return null;
		}
		if (changed) {
			for (const id of this.positionOrder) {
				if (player[id] === -1 && next[id] !== -1) {
					return { edge: id, value: next[id] };
				}
			}
		}
		return this.guessHint(player);
	}

	guessHint(player) {
		for (const id of this.positionOrder) {
			if (player[id] !== -1) {
				continue;
			}
			for (const value of [1, 0]) {
				const trial = player.slice();
				trial[id] = value;
				if (!this.propagate(trial)) {
					return { edge: id, value: 1 - value, rounds: this.lastRounds };
				}
			}
		}
		return null;
	}

	countOn(state) {
		let on = 0;
		for (const value of state) {
			if (value === 1) {
				on++;
			}
		}
		return on;
	}

	solves() {
		this.stats = { rounds: 0, firstGuessAfter: null, guesses: 0, guessRounds: 0, maxGuessRounds: 0 };
		const state = this.emptyState();
		for (let step = 0; step < state.length; step++) {
			const consistent = this.propagate(state);
			this.stats.rounds += this.lastRounds;
			if (!consistent) {
				return false;
			}
			if (!state.includes(-1)) {
				return true;
			}
			const forced = this.guessHint(state);
			if (!forced) {
				return false;
			}
			if (this.stats.guesses === 0) {
				this.stats.firstGuessAfter = this.countOn(state);
			}
			this.stats.guesses++;
			this.stats.guessRounds += forced.rounds;
			this.stats.maxGuessRounds = Math.max(this.stats.maxGuessRounds, forced.rounds);
			state[forced.edge] = forced.value;
		}
		return false;
	}

	propagate(state) {
		this.lastRounds = 0;
		for (let i = 0; i <= state.length; i++) {
			const next = state.slice();
			const changed = this.round(state, next);
			if (changed === null) {
				this.lastRounds++;
				return false;
			}
			if (!changed) {
				return true;
			}
			this.lastRounds++;
			state.set(next);
		}
		return true;
	}

	round(src, dst) {
		const cells = this.applyCellRules(src, dst);
		if (cells === null) {
			return null;
		}
		const vertices = this.applyVertexRules(src, dst);
		if (vertices === null) {
			return null;
		}
		const loops = this.applyLoopRule(src, dst);
		if (loops === null) {
			return null;
		}
		return cells || vertices || loops;
	}

	count(state, ids) {
		let on = 0;
		let unknown = 0;
		for (const id of ids) {
			if (state[id] === 1) {
				on++;
			}
			else if (state[id] === -1) {
				unknown++;
			}
		}
		return { on, unknown };
	}

	write(src, dst, ids, value) {
		for (const id of ids) {
			if (src[id] !== -1) {
				continue;
			}
			if (dst[id] === -1) {
				dst[id] = value;
			}
			else if (dst[id] !== value) {
				return false;
			}
		}
		return true;
	}

	applyCellRules(src, dst) {
		let changed = false;
		for (let c = 0; c < this.cellEdges.length; c++) {
			const clue = this.clues[c];
			if (clue == null) {
				continue;
			}
			const ids = this.cellEdges[c];
			const counts = this.count(src, ids);
			if (counts.on > clue || counts.on + counts.unknown < clue) {
				return null;
			}
			if (counts.unknown === 0) {
				continue;
			}
			let value = -1;
			if (counts.on === clue) {
				value = 0;
			}
			else if (counts.on + counts.unknown === clue) {
				value = 1;
			}
			if (value === -1) {
				continue;
			}
			if (!this.write(src, dst, ids, value)) {
				return null;
			}
			changed = true;
		}
		return changed;
	}

	applyVertexRules(src, dst) {
		let changed = false;
		for (const ids of this.vertexEdges) {
			const counts = this.count(src, ids);
			if (counts.on > 2) {
				return null;
			}
			if (counts.on === 1 && counts.unknown === 0) {
				return null;
			}
			if (counts.unknown === 0) {
				continue;
			}
			let value = -1;
			if (counts.on === 2) {
				value = 0;
			}
			else if (counts.unknown === 1) {
				value = counts.on === 1 ? 1 : 0;
			}
			if (value === -1) {
				continue;
			}
			if (!this.write(src, dst, ids, value)) {
				return null;
			}
			changed = true;
		}
		return changed;
	}

	find(parent, v) {
		while (parent[v] !== v) {
			parent[v] = parent[parent[v]];
			v = parent[v];
		}
		return v;
	}

	cellOnCounts(state) {
		const cellOn = new Int32Array(this.model.cellCount);
		let unsatisfied = 0;
		for (let c = 0; c < this.cellEdges.length; c++) {
			const counts = this.count(state, this.cellEdges[c]);
			cellOn[c] = counts.on;
			const clue = this.clues[c];
			if (clue != null && counts.on !== clue) {
				unsatisfied++;
			}
		}
		return { cellOn, unsatisfied };
	}

	closesSolution(e, chainEdges, totalOn, cells) {
		if (chainEdges !== totalOn) {
			return false;
		}
		let unsatisfied = cells.unsatisfied;
		for (const c of e.cells) {
			const clue = this.clues[c];
			if (clue == null) {
				continue;
			}
			if (cells.cellOn[c] !== clue) {
				unsatisfied--;
			}
			if (cells.cellOn[c] + 1 !== clue) {
				unsatisfied++;
			}
		}
		return unsatisfied === 0;
	}

	applyLoopRule(src, dst) {
		const vertexCount = this.model.vertexCount;
		const parent = new Int32Array(vertexCount);
		const chainEdges = new Int32Array(vertexCount);
		const degree = new Int32Array(vertexCount);
		for (let v = 0; v < vertexCount; v++) {
			parent[v] = v;
		}

		let totalOn = 0;
		let cycleVertex = -1;
		for (const e of this.model.edges) {
			if (src[e.id] !== 1) {
				continue;
			}
			totalOn++;
			degree[e.v1]++;
			degree[e.v2]++;
			const ra = this.find(parent, e.v1);
			const rb = this.find(parent, e.v2);
			if (ra === rb) {
				if (cycleVertex !== -1) {
					return null;
				}
				chainEdges[ra]++;
				cycleVertex = e.v1;
			}
			else {
				parent[ra] = rb;
				chainEdges[rb] += chainEdges[ra] + 1;
			}
		}
		for (let v = 0; v < vertexCount; v++) {
			if (degree[v] > 2) {
				return null;
			}
		}

		const cells = this.cellOnCounts(src);

		if (cycleVertex !== -1) {
			const root = this.find(parent, cycleVertex);
			if (chainEdges[root] !== totalOn || cells.unsatisfied > 0) {
				return null;
			}
			const unknowns = [];
			for (let id = 0; id < src.length; id++) {
				if (src[id] === -1) {
					unknowns.push(id);
				}
			}
			if (!this.write(src, dst, unknowns, 0)) {
				return null;
			}
			return unknowns.length > 0;
		}

		let changed = false;
		for (const e of this.model.edges) {
			if (src[e.id] !== -1) {
				continue;
			}
			if (degree[e.v1] !== 1 || degree[e.v2] !== 1) {
				continue;
			}
			const ra = this.find(parent, e.v1);
			const rb = this.find(parent, e.v2);
			if (ra !== rb) {
				continue;
			}
			if (this.closesSolution(e, chainEdges[ra], totalOn, cells)) {
				continue;
			}
			if (!this.write(src, dst, [e.id], 0)) {
				return null;
			}
			changed = true;
		}
		return changed;
	}
}
