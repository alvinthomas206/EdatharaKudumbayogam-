import { translate } from './family-language.js';
import { findKinship } from './tree-kinship.js';

export function treeRelationshipFinder(onPickChange, onPathChange) {
    const form = document.getElementById('tree-relation-form');
    const fields = [...form.querySelectorAll('input')];
    const pick = [...form.querySelectorAll('[data-relation-pick]')];
    const choices = document.getElementById('tree-relation-choices');
    const instruction = document.getElementById('tree-relation-instruction');
    const output = document.getElementById('tree-relation-result');
    const explanation = document.getElementById('tree-relation-explanation');
    const path = document.getElementById('tree-relation-path');
    const normalize = (value) => value.trim().normalize('NFC').toLocaleLowerCase();
    let people = new Map();
    let labelsById = new Map();
    let idsByLabel = new Map();
    let roster = '';
    let picking = -1;
    let pair = null;
    let highlightedPath = [];

    function showPath(nextPath) {
        if (nextPath.length === highlightedPath.length && nextPath.every((id, i) => id === highlightedPath[i])) return;
        highlightedPath = nextPath;
        onPathChange(nextPath);
    }

    function updateHint() {
        instruction.textContent = translate(picking === 0 ? 'relationChooseFirst'
            : picking === 1 ? 'relationChooseSecond' : 'relationInstructions');
    }

    function setPicking(index) {
        if (index === picking) return;
        picking = index;
        pick.forEach((control, slot) => control.setAttribute('aria-pressed', String(slot === picking)));
        updateHint();
        onPickChange();
    }

    function clearResult() {
        pair = null;
        output.textContent = explanation.textContent = path.textContent = '';
        showPath([]);
    }

    function resolve(input) {
        const value = normalize(input.value);
        if (!value) return { error: 'relationTwoNames' };
        const id = idsByLabel.get(value);
        if (id) return { id };
        const matches = [...people.values()].filter((person) =>
            [person.name, person.nameMl].some((name) => name && normalize(name).includes(value)));
        const exact = matches.filter((person) =>
            [person.name, person.nameMl].some((name) => name && normalize(name) === value));
        const candidates = exact.length ? exact : matches;
        return candidates.length === 1 ? { id: candidates[0].id }
            : { error: candidates.length ? 'relationAmbiguous' : 'relationNameMissing' };
    }

    function renderResult() {
        if (!pair) return;
        const [first, second] = pair.map((id) => people.get(id));
        const connection = findKinship(first.id, second.id, people);
        output.textContent = connection
            ? second.name + ' is ' + first.name + '’s ' + connection.label + '.'
            : translate('relationNoPath');
        explanation.textContent = connection?.detail || '';
        path.textContent = connection ? translate('relationPath') + ' ' +
            connection.path.map((id) => people.get(id).name).join(' → ') : '';
        showPath(connection?.path ?? []);
    }

    function compare() {
        const [first, second] = fields.map(resolve);
        clearResult();
        const issue = first.error || second.error || (first.id === second.id ? 'relationSamePerson' : '');
        if (issue) {
            output.textContent = translate(issue);
            return;
        }
        pair = [first.id, second.id];
        fields.forEach((field, index) => { field.value = labelsById.get(pair[index]); });
        renderResult();
    }

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        setPicking(-1);
        compare();
    });
    fields.forEach((field) => field.addEventListener('input', clearResult));
    pick.forEach((control, index) => control.addEventListener('click', () => setPicking(picking === index ? -1 : index)));
    document.getElementById('tree-relation-swap').addEventListener('click', () => {
        [fields[0].value, fields[1].value] = [fields[1].value, fields[0].value];
        setPicking(-1);
        if (fields.every((field) => field.value.trim())) compare();
        else clearResult();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && picking !== -1) {
            const selected = pick[picking];
            setPicking(-1);
            selected.focus();
        }
    });
    document.addEventListener('familylanguagechange', () => {
        updateHint();
        renderResult();
    });

    updateHint();
    return {
        isPicking: () => picking !== -1,
        choose(person) {
            if (picking === -1) return false;
            const target = picking;
            fields[target].value = labelsById.get(person.id);
            setPicking(-1);
            if (fields.every((field) => field.value.trim())) {
                compare();
                output.focus();
            } else {
                clearResult();
                pick[1 - target].focus();
            }
            return true;
        },
        setPeople(records, preserve) {
            if (!preserve) {
                fields.forEach((field) => { field.value = ''; });
                setPicking(-1);
                clearResult();
            }
            const selections = fields.map((field) => idsByLabel.get(normalize(field.value)));
            people = new Map(records.map((person) => [person.id, person]));
            const nextRoster = JSON.stringify(records.map(({ id, name, branch, generation }) => [id, name, branch, generation]));
            if (nextRoster !== roster) {
                roster = nextRoster;
                labelsById = new Map();
                idsByLabel = new Map();
                for (const person of records) {
                    const base = [person.name, person.branch, translate('treeGeneration') + ' ' + person.generation]
                        .filter(Boolean).join(' · ');
                    let label = base;
                    let suffix = 2;
                    while (idsByLabel.has(normalize(label))) label = base + ' (' + suffix++ + ')';
                    labelsById.set(person.id, label);
                    idsByLabel.set(normalize(label), person.id);
                }
                choices.replaceChildren(...[...labelsById.values()].map((label) => new Option(label)));
                fields.forEach((field, index) => {
                    if (selections[index]) field.value = labelsById.get(selections[index]) || '';
                });
            }
            if (pair?.every((id) => people.has(id))) renderResult();
            else if (pair) clearResult();
        }
    };
}
