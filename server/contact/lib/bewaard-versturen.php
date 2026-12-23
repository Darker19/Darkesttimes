<?php
// Verstuurt bewaarde berichten alsnog (daglimiet bereikt, Migadu was even niet bereikbaar of weigerde).
// Draait elk uur via darkesttimes-bewaard.timer op de VPS: docker exec contact-php-1 php /app/lib/bewaard-versturen.php
// Houdt zich aan dezelfde daglimiet; wat niet past, blijft staan voor de volgende keer.
// Eén bericht dat niet lukt, houdt de andere niet tegen. Na 3 weigeringen probeert hij het nog eens per dag.
// Staat een bericht vast (3 weigeringen of ouder dan een dag), dan krijgt Ricardo daar één keer een mail over.

require '/app/lib/mail.php';

const MAX_POGINGEN = 3;
const DAG = 86400;

$bestanden = glob(BEWAARD . '/*.json') ?: [];
sort($bestanden);
$verstuurd = 0;
$storingen = 0;
foreach ($bestanden as $bestand) {
    $b = json_decode((string)file_get_contents($bestand), true);
    if (!is_array($b)) {
        error_log('Onleesbaar bewaard bericht: ' . basename($bestand));
        continue;
    }
    $pogingen = $b['pogingen'] ?? 0;
    // Een kwartier speling, omdat de timer niet elke keer op dezelfde seconde draait
    if ($pogingen < MAX_POGINGEN || time() - ($b['laatste'] ?? 0) >= DAG - 900) {
        $uitkomst = verstuur(maakMail($b));
        if ($uitkomst === 'ok') {
            unlink($bestand);
            $verstuurd++;
            $storingen = 0;
            continue;
        }
        if ($uitkomst === 'daglimiet') {
            break;
        }
        if ($uitkomst === 'storing') {
            // Twee keer achter elkaar: het ligt aan de verbinding, dus het volgende uur verder
            if (++$storingen >= 2) {
                break;
            }
            continue;
        }
        $storingen = 0;
        $b['pogingen'] = ++$pogingen;
        $b['laatste'] = time();
        schrijfBericht($bestand, $b);
    }
    if (empty($b['gemeld']) && ($pogingen >= MAX_POGINGEN || time() - $b['tijd'] >= DAG)
        && verstuur(maakSeintje($b, $bestand)) === 'ok') {
        $b['gemeld'] = true;
        schrijfBericht($bestand, $b);
    }
}
$over = count(glob(BEWAARD . '/*.json') ?: []);
if ($verstuurd > 0 || $over > 0) {
    echo date('c') . " bewaard verstuurd: $verstuurd, nog bewaard: $over\n";
}
