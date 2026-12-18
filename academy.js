// City challenges are data. Neither answers nor question source are evaluated.
const Academy = (() => {
    const rewards = Object.freeze({ coins: 25, xp: 10, reviewCoins: 3 });
    const el = id => document.getElementById(id);
    const engine = () => window.CityEngine;
    const topics = [
        ["Variables", /assign|variable|identifier/],
        ["Numbers & arithmetic", /arith|integer|number|float|division|modulo|data type/],
        ["Strings", /string|text/],
        ["Conditions", /boolean|condition|comparison|logical|elif|branch/],
        ["Loops", /loop|iteration|range/],
        ["Lists & tuples", /list|tuple|index/],
        ["Functions", /function|parameter|return/],
        ["Dictionaries", /dictionary|dictionaries/],
        ["Debugging", /debug|syntax|error/],
        ["Algorithms", /algorithm|search/]
    ];
    let bank;
    function questions() {
        if (bank) return bank;
        const make = (id,index,type,puzzle) => ({ id:"academy:"+id, index, type, ...puzzle });
        bank = [
            make("plots",0,"output",{ task:"How many plots are still available?", code:"plots = 9\nplots -= 2\nprint(plots)", answer:"7",
                hint:"Subtract two occupied plots from nine.", explanation:"The -= operator updates plots from 9 to 7." }),
            make("tolls",1,"output",{ task:"Predict the total road cost.",code:"tiles = 4\nprice = 10\nprint(tiles * price)",answer:"40",
                hint:"Multiply the tile count by the price.",explanation:"Four tiles at ten coins each cost forty coins." }),
            make("sign",2,"output",{task:"Write the exact street sign, without quotes.",code:'print("Oak" + " Lane")',answer:"Oak Lane",exact:true,
                hint:"Keep the space at the start of the second string.",explanation:"The + operator joins the two strings without removing their spaces."}),
            make("grid",3,"code-choice",{task:"The lights should work even when demand equals supply.",code:"demand = 40\nsupply = 40\non = demand ___ supply",
                answer:"<=", inputLabel:"Fill the missing operator",hint:"The comparison must include equality.",explanation:"Demand less than or equal to supply fits the grid."}),
            make("parcels",4,"code-builder",LivingLessons.loading(4)),
            make("blocks",5,"output",{task:"Count homes across the three blocks.",code:"blocks = (3, 5, 4)\nprint(sum(blocks))", answer:"12",
                hint:"A tuple stores a sequence. Add its entries.",explanation:"sum adds 3, 5 and 4 to give 12 homes."}),
            make("clinic",6,"code-choice",LivingLessons.coverage(4,8)),
            make("order",7,"output",LivingLessons.inventory({wood:2,metal:3},{wood:4,metal:2})),
            make("signal",8,"bug",LivingLessons.signal(["red","green","red"])),
            make("route",9,"mcq",LivingLessons.algorithm())
        ];
        for (const q of [...houseQuestions,...rocketQuestions,...robotQuestions]) {
            if (!q.options || !Number.isInteger(q.correct) || q.builderTokens) continue;
            const index = q.type === "bug" ? 8 : topics.findIndex(([,pattern]) => pattern.test(q.concept.toLowerCase()));
            if (index < 0) continue;
            const fill = q.type === "code-completion";
            const typed = q.type === "output" || fill;
            const answer = q.options[q.correct];
            // Prose answers and multi-line printouts need different input conventions.
            if (typed && !fill && (!q.code || !/^(?:-?\d+(?:\.\d+)?|True|False|Python)$/.test(answer))) continue;
            bank.push({id:q.id,index,type:q.type,task:q.question,code:q.code || "",hint:q.hint,explanation:q.explanation,
                inputLabel:fill ? "Enter the missing Python code" : undefined,
                options:typed ? null : q.options,answer:typed ? String(answer) : q.correct,notes:q.optionNotes,exact:typed});
        }
        return bank;
    }

    function solved(id) { return ChallengeCredit.hasSolved(id); }
    function render() {
        el("hud-mistakes-count").textContent = runMistakes.length;
        el("hud-daily-badge").textContent = DailyBuildManager.isCompletedToday() ? "Completed" : "3 questions";
        const nextQuestion = questions().find(q => !solved(q.id));
        el("learn-continue").textContent = nextQuestion ? "Next exercise · "+topics[nextQuestion.index][0] : "Review a random exercise";
        if (nextQuestion) el("learn-continue").textContent+=" · "+nextQuestion.task;
        const story=el("learn-story");
        const chapter=LivingChapters.active();
        const practice=chapter && [...el("living-actions").querySelectorAll("button")].find(b=>
            /Audit Water Use|Fix the Calculation|Debug the Signal|Learn the Route Algorithm|Write the Coverage Rule|Check Stock with Python|Check the Loading Script|Try Python/.test(b.textContent));
        story.hidden=!practice;
        if (practice) {
            story.textContent="Chapter "+chapter.number+" · "+practice.textContent;
            story.onclick=()=>[...el("living-actions").querySelectorAll("button")].find(b=>b.textContent===practice.textContent)?.click();
        }
        const task=el("tracker-action");
        if (task.textContent && task.onclick) {
            story.hidden=false;
            story.textContent=task.textContent;
            story.onclick=()=>{el("city-menu").close(); task.click();};
            el("learn-continue").textContent="Independent practice · "+(nextQuestion?.task || "Review");
        }
        story.classList.toggle("primary",!story.hidden);
        el("learn-continue").classList.toggle("primary",story.hidden);
        const list = el("topic-list");
        list.replaceChildren();
        const ledger = ChallengeCredit.getData().filter(r => r.citySeen);
        const seen = new Set(questions().map(q => q.id));
        const records = ledger.filter(r => seen.has(r.id));
        el("learning-total").textContent = (Island.active()?Island.skillLine()+". ":"")+records.filter(r => r.solved).length + " recorded practice exercises solved · " +
            (records.length ? records.filter(r => r.firstCorrect).length + "/" + records.length + " correct on first try" : "No independent practice recorded yet. Story progress is saved separately") + ". Topic totals include shared Python World answers. Campaign milestones are in Missions.";
        if(Island.active()) el("learning-total").textContent=Island.skillLine()+" · "+records.filter(r=>r.solved).length+" extra practice questions solved";
        topics.forEach(([name],i) => {
            const group = questions().filter(q => q.index === i);
            const btn = document.createElement("button");
            btn.textContent = name + " · " + group.filter(q => solved(q.id)).length + "/" + group.length;
            btn.onclick = () => start({topic:i});
            list.append(btn);
        });
        el("learn-continue").onclick = () => start();
        el("learn-quick").onclick = () => start({limit:5});
        el("learn-world").onclick = () => {
            el("world-exit").hidden = false;
            openWorldMap("city");
        };
        el("world-exit").onclick = () => {
            worldMapScreen.style.display = gameScreen.style.display = startScreen.style.display = cityChallengeModal.style.display = "none";
            el("world-exit").hidden = true;
            el("nav-python").focus();
        };
    }

    function start(options = {}) {
        window.CityChallengeSession = {mode:"practice",done:0,coins:0,first:0,seen:new Set(),...options};
        next();
    }

    function fund(spec, resume) { start({ cost:spec.cost, purchase:spec.name, resume }); }

    function next() {
        const session = window.CityChallengeSession;
        if (!session) return;
        session.seen ||= new Set();
        const pool = questions().filter(q => (session.topic == null || q.index === session.topic) &&
            (session.mode !== "crisis" || ["bug","output"].includes(q.type)));
        let available = pool.filter(q => !session.seen.has(q.id));
        if (!available.length) { session.seen.clear(); available = pool; }
        const q = available.find(q => !solved(q.id)) || available[Math.floor(Math.random() * available.length)];
        session.seen.add(q.id);
        presentCityModalQuestion(session, q);
    }

    function attempt(q, answer) {
        const id = q.id;
        if (!runMistakes.some(m => m.exercise === id)) {
            runMistakes.push({ exercise:id, levelIndex: -1, levelNumber:engine().getCityLevel(), levelName:"Python Academy",
                type:q.type, questionText:q.task, code:q.code, concept:q.topic, userAnswer:answer,
                correctAnswer:q.lines ? q.answer.split(",").map(i => q.lines[i]).join("\n")
                    : q.options ? q.options[q.answer] : q.repairs ? q.repairs[q.repairAnswer] : String(q.answer),
                explanation:q.explanation || q.hint, puzzle:q });
        }
    }

    function present(session, question) {
        const crisis = session.mode === "crisis", upgrade = session.mode === "upgrade";
        const q = {...question, topic:topics[question.index][0],filename:"city.py"};
        const gap = () => Math.max(0,(session.cost || 0) - engine().getCodeCoins());
        const first = !solved(q.id);
        let missed = false;
        const title = crisis ? session.crisis.title + " · Fix " + (session.solvedCount+1) + "/2"
            : upgrade ? "Upgrade · " + session.cost + " coins"
            : session.resume ? session.purchase + " · " + session.cost + " coins"
            : session.limit ? "Quick Practice · " + (session.done+1) + "/" + session.limit : "Python Academy";
        PythonWorkshop.open({
            title, variant:crisis ? "service_solar" : "education_academy", puzzle:q, academy:true,
            prize:() => crisis ? "Two fixes restore service" : upgrade ? "Approve tier " + session.targetTier
                : session.resume ? gap() + " more coins needed" : first ? "First solution" : "Review",
            canAnswer:() => window.CityChallengeSession === session && !session.completed &&
                (!crisis || (CityCrisisManager.state.activeCrisisId === session.crisisId &&
                    !(session.crisisId === "grid_overload" && PoweringUp.active()))),
            onWrong:answer => {
                missed = true;
                attempt(q,answer);
            },
            onCorrect:() => {
                let reward, label = "Next Challenge", action = next, message = "";
                if (first) CityQuestManager.recordCorrectAnswer();
                if (crisis) {
                    if (++session.solvedCount === session.totalRequired) {
                        session.completed = true;
                        if (CityCrisisManager.resolveActiveCrisis(session.crisisId))
                            reward = applyPythonChallengeRewards({baseCoins:200,baseXp:100,quiet:true});
                        label = "Return to City"; action = PythonWorkshop.close;
                        message = "Service restored.";
                    } else message = "One more fix will restore service.";
                } else if (upgrade) {
                    const {x,y,cost,targetTier,buildingId} = session;
                    const b = window.CityCanvas.grid[y]?.[x]?.building;
                    session.completed = true;
                    if (b?.id === buildingId && (b.tier || b.level || 1) === targetTier-1 &&
                        window.CityCanvas.CATALOG[b.variantId]?.upgradeCosts?.[targetTier-2] === cost &&
                        engine().spendCodeCoins(cost)) {
                        window.CityCanvas.upgradeBuildingAt(x,y);
                        reward = applyPythonChallengeRewards({baseCoins:0,baseXp:15,quiet:true});
                        message = "Tier " + targetTier + " installed for " + cost + " coins.";
                    } else message = "Building or funds changed. No payment taken.";
                    label = "Return to City"; action = PythonWorkshop.close;
                } else {
                    session.done++;
                    session.first += Number(!missed);
                    // Full reward once. Repetition pays only for a genuine funding gap
                    // or after exhausting the whole bank, never extra XP.
                    const coins = first ? rewards.coins : (session.resume || questions().every(item => solved(item.id)))
                        ? Math.min(rewards.reviewCoins,session.resume ? gap() : Infinity) : 0;
                    reward = applyPythonChallengeRewards({baseXp:first ? rewards.xp : 0,baseCoins:coins,quiet:true});
                    session.coins += reward.earnedCoins;
                    if (session.resume) {
                        message = gap() + " coins still needed for " + session.purchase + ".";
                        if (!gap()) {
                            message = "Funds ready. Review the purchase before spending.";
                            label = "Return to " + session.purchase;
                            action = () => { PythonWorkshop.close(); session.resume(); };
                        }
                    } else if (session.done === session.limit) {
                        message = session.done + " solved · " + session.first + " on first try · " + session.coins + " coins this session";
                        label = "Continue Learning"; action = () => start();
                    }
                }
                const earned = reward && (reward.earnedCoins || reward.earnedXp) ? "+" + reward.earnedCoins + " coins · +" + reward.earnedXp + " XP" : "";
                return {feedback:q.explanation,completion:{title:"Correct!",reward:earned,message,label,action}};
            }
        });
    }
    return {render,start,fund,next,present,questions,rewards};
})();
