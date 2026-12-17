# Raumklima für die Oxocard Science+ (NanoPy, nicht Python).
#
# Zeigt CO2, Temperatur und Feuchte auf dem Display und schickt sie alle 5 Minuten an Home
# (F-CLIM-02). Der Sensor läuft dauerhaft (kein sleep()): Die Karte hängt am USB, und so bleiben
# die Sensoren eingeschwungen.
#
# Einrichten: In Home unter Settings → Sensors einen Sensor anlegen und den Schlüssel unten
# eintragen. Den Schlüssel nicht einchecken.

API_URL = "https://home.vti.earth/api/climate/readings"
SENSOR_KEY = "hk_HIER_DEN_SCHLUESSEL_EINTRAGEN"
SEND_EVERY = 300        # Sekunden (5 Minuten)
FIRST_SEND_AFTER = 60   # Sekunden nach dem Start: CO2-Sensor erst einschwingen lassen

setPrecision(1)
setTimeZone("CET-1CEST,M3.5.0,M10.5.0/3")

ppm:int
ppmMax:int
ppmMin:int
temp:float
humidity:float

startedAt:long = 0
lastSentAt:long = 0
headersSet:int = 0
sendStatus = ""

def adjustBacklight():
    l = getAmbientLux()
    bl:float
    if l < 1:
        bl = 0
    elif l < 50:
        bl = 0.02
    elif l < 100:
        bl = 0.1
    elif l < 1000:
        bl = 0.2
    else:
        bl = 1
    backlight(bl)

def readSensors():
    temp = getTemperature()
    humidity = getHumidity()
    ppm = getCO2()
    if ppm > 0:
        if (ppm < ppmMin) or (ppmMin == 0):
            ppmMin = ppm
        if ppm > ppmMax:
            ppmMax = ppm

# Schickt die aktuellen Werte als JSON. Home antwortet mit 200, wenn die Messung gespeichert ist.
def sendReading():
    if isConnected() == false:
        sendStatus = "offline"
        return
    if headersSet == 0:
        clearRequestHeaders()
        addRequestHeader("Authorization", "Bearer " + SENSOR_KEY)
        addRequestHeader("Content-Type", "application/json")
        headersSet = 1
    body = "{\"temperature\":" + temp + ",\"humidity\":" + humidity
    if ppm > 0:
        body = body + ",\"co2\":" + ppm
    body = body + "}"
    if postRequest(API_URL, body):
        h = getHour()
        m = getMinute()
        hh = "" + h
        mm = "" + m
        if h < 10:
            hh = "0" + h
        if m < 10:
            mm = "0" + m
        sendStatus = "sent " + hh + ":" + mm
    else:
        sendStatus = "send failed"

def sendWhenDue():
    now = getEpoch()
    if startedAt == 0:
        startedAt = now
    if now - startedAt < FIRST_SEND_AFTER:
        return
    if (lastSentAt == 0) or (now - lastSentAt >= SEND_EVERY):
        lastSentAt = now
        sendReading()

# CO2-Stufen wie in Home: bis 550 ausgezeichnet, bis 1000 gut, bis 1600 lüften, darüber schlecht.
def setPPMFillColor(value:int):
    sat = 250
    val = 150
    if value < 551:
        hue = 180
        sat = 200
    elif value < 1001:
        hue = 100
    elif value < 1601:
        hue = 30
    else:
        hue = 250
    fillHSV(hue, sat, val)

def showBonus(value:int):
    textAlignment(TEXT_ALIGN_CENTER)
    if value < 551:
        stroke(0, 0, 255)
        textFont(FONT_ROBOTO_48)
        drawText(120, 180, "Well done!")
    elif value < 1001:
        stroke(0, 255, 0)
        textFont(FONT_ROBOTO_48)
        drawText(120, 180, "All good :)")
    elif value < 1601:
        stroke(255, 0, 0)
        textFont(FONT_ROBOTO_64)
        drawText(120, 170, "Lüften!")
    else:
        stroke(255, 0, 0)
        textFont(FONT_ROBOTO_32)
        drawText(120, 190, "We'll all die!")
    stroke(255, 255, 255)

def showStats():
    clear()
    background(0, 0, 0)
    textAlignment(TEXT_ALIGN_LEFT)

    hue = 164
    sat = 71
    val = 142
    fillHSV(hue, sat, val)

    # Boxen
    drawRectangleRounded(0, 0, 118, 80, 5)      # Temperatur
    drawRectangleRounded(122, 0, 117, 80, 5)    # Feuchte
    setPPMFillColor(ppm)
    drawRectangleRounded(0, 85, 239, 80, 5)     # CO2
    fillHSV(hue, sat, val)

    # Beschriftung
    textFont(FONT_ROBOTO_16)
    strokeHSV(0, 0, 255)
    drawText(5, 10, "Temperature")
    drawText(130, 10, "Humidity")
    drawText(5, 95, "CO2")

    # Werte
    textFont(FONT_ROBOTO_32)
    drawText(10, 30, "" + temp + "°C")
    drawText(135, 30, "" + humidity + "%")
    drawText(10, 115, "" + ppm + " ppm")
    textFont(FONT_ROBOTO_16)
    textAlignment(TEXT_ALIGN_RIGHT)
    drawText(235, 95, "Min: " + ppmMin)
    drawText(235, 120, "Max: " + ppmMax)
    # Zustand der Übertragung, z. B. "sent 14:05" oder "send failed"
    drawText(235, 145, sendStatus)

def onDraw():
    adjustBacklight()
    readSensors()
    showStats()
    showBonus(ppm)
    sendWhenDue()
    update()
    delay(1000)
