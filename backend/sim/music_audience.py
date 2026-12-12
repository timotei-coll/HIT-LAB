"""Optional general-music audience scenario; not an online or daily rate."""
import random
from decimal import Decimal, ROUND_HALF_UP


def general_music_flags(online_flags, rate=0.96, seed=42):
    """Return a new boolean list in original order; preserve all online listeners.

    This is a fixed-quota scenario, not an estimate of individual behaviour.
    Additional listeners are sampled uniformly among non-online agents.
    """
    flags = list(online_flags)
    if any(type(x) is not bool for x in flags):
        raise ValueError('online_flags must contain booleans')
    p = Decimal(str(rate))
    if not p.is_finite() or not 0 <= p <= 1:
        raise ValueError('rate must be finite and in [0, 1]')
    target = int((p * len(flags)).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    already = sum(flags)
    if already > target:
        raise ValueError('Online listener count exceeds the general audience quota')
    candidates = [i for i, flag in enumerate(flags) if not flag]
    for i in random.Random(seed).sample(candidates, target - already):
        flags[i] = True
    return flags


if __name__ == '__main__':
    online = [True] * 4678 + [False] * 5322
    result = general_music_flags(online)
    assert sum(result) == 9600
    assert sum(online) == 4678
    assert all(not x or y for x, y in zip(online, result))
    assert result == general_music_flags(online)
    assert sum(general_music_flags([False] * 10000)) == 9600
    assert general_music_flags([]) == []
    try:
        general_music_flags([True] * 10, rate=0.5)
    except ValueError:
        pass
    else:
        raise AssertionError('Expected incompatible quota error')
    print('PASS: 10000 agents; 9600 general music listeners; 4678 online listeners unchanged')
