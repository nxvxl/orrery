package space

import (
	"strings"
	"time"
	_ "time/tzdata"
	"unicode/utf8"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

// supportedCurrencies is the ISO 4217 active alphabetic code set accepted as
// a space base currency in the MVP.
var supportedCurrencies = map[string]struct{}{
	"AED": {}, "AFN": {}, "ALL": {}, "AMD": {}, "ANG": {}, "AOA": {}, "ARS": {}, "AUD": {},
	"AWG": {}, "AZN": {}, "BAM": {}, "BBD": {}, "BDT": {}, "BGN": {}, "BHD": {}, "BIF": {},
	"BMD": {}, "BND": {}, "BOB": {}, "BOV": {}, "BRL": {}, "BSD": {}, "BTN": {}, "BWP": {},
	"BYN": {}, "BZD": {}, "CAD": {}, "CDF": {}, "CHE": {}, "CHF": {}, "CHW": {}, "CLF": {},
	"CLP": {}, "CNY": {}, "COP": {}, "COU": {}, "CRC": {}, "CUC": {}, "CUP": {}, "CVE": {},
	"CZK": {}, "DJF": {}, "DKK": {}, "DOP": {}, "DZD": {}, "EGP": {}, "ERN": {}, "ETB": {},
	"EUR": {}, "FJD": {}, "FKP": {}, "GBP": {}, "GEL": {}, "GHS": {}, "GIP": {}, "GMD": {},
	"GNF": {}, "GTQ": {}, "GYD": {}, "HKD": {}, "HNL": {}, "HTG": {}, "HUF": {}, "IDR": {},
	"ILS": {}, "INR": {}, "IQD": {}, "IRR": {}, "ISK": {}, "JMD": {}, "JOD": {}, "JPY": {},
	"KES": {}, "KGS": {}, "KHR": {}, "KMF": {}, "KPW": {}, "KRW": {}, "KWD": {}, "KYD": {},
	"KZT": {}, "LAK": {}, "LBP": {}, "LKR": {}, "LRD": {}, "LSL": {}, "LYD": {}, "MAD": {},
	"MDL": {}, "MGA": {}, "MKD": {}, "MMK": {}, "MNT": {}, "MOP": {}, "MRU": {}, "MUR": {},
	"MVR": {}, "MWK": {}, "MXN": {}, "MXV": {}, "MYR": {}, "MZN": {}, "NAD": {}, "NGN": {},
	"NIO": {}, "NOK": {}, "NPR": {}, "NZD": {}, "OMR": {}, "PAB": {}, "PEN": {}, "PGK": {},
	"PHP": {}, "PKR": {}, "PLN": {}, "PYG": {}, "QAR": {}, "RON": {}, "RSD": {}, "RUB": {},
	"RWF": {}, "SAR": {}, "SBD": {}, "SCR": {}, "SDG": {}, "SEK": {}, "SGD": {}, "SHP": {},
	"SLE": {}, "SLL": {}, "SOS": {}, "SRD": {}, "SSP": {}, "STN": {}, "SVC": {}, "SYP": {},
	"SZL": {}, "THB": {}, "TJS": {}, "TMT": {}, "TND": {}, "TOP": {}, "TRY": {}, "TTD": {},
	"TWD": {}, "TZS": {}, "UAH": {}, "UGX": {}, "USD": {}, "USN": {}, "UYI": {}, "UYU": {},
	"UYW": {}, "UZS": {}, "VED": {}, "VES": {}, "VND": {}, "VUV": {}, "WST": {}, "XAF": {},
	"XAG": {}, "XAU": {}, "XCD": {}, "XCG": {}, "XDR": {}, "XOF": {}, "XPD": {}, "XPF": {},
	"XPT": {}, "YER": {}, "ZAR": {}, "ZMW": {}, "ZWG": {},
}

// NormalizeCurrency trims and uppercases a currency code, then validates it
// against the supported ISO 4217 alphabetic set.
func NormalizeCurrency(raw string) (string, *validate.FieldError) {
	code := strings.ToUpper(strings.TrimSpace(raw))
	if code == "" {
		return "", &validate.FieldError{Field: "base_currency", Code: "required", Message: "base currency is required"}
	}
	if _, ok := supportedCurrencies[code]; !ok {
		return "", &validate.FieldError{Field: "base_currency", Code: "invalid_currency", Message: "base currency must be a supported ISO 4217 code"}
	}
	return code, nil
}

// NormalizeTimezone trims and validates an IANA timezone name.
func NormalizeTimezone(raw string) (string, *validate.FieldError) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", &validate.FieldError{Field: "timezone", Code: "required", Message: "timezone is required"}
	}
	if len(name) > 64 || name == "Local" {
		return "", &validate.FieldError{Field: "timezone", Code: "invalid_timezone", Message: "timezone must be a valid IANA timezone"}
	}
	if _, err := time.LoadLocation(name); err != nil {
		return "", &validate.FieldError{Field: "timezone", Code: "invalid_timezone", Message: "timezone must be a valid IANA timezone"}
	}
	return name, nil
}

// NormalizeName trims and validates a space name.
func NormalizeName(raw string) (string, *validate.FieldError) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", &validate.FieldError{Field: "name", Code: "required", Message: "name is required"}
	}
	if utf8.RuneCountInString(name) > 80 {
		return "", &validate.FieldError{Field: "name", Code: "too_long", Message: "name must be at most 80 characters"}
	}
	return name, nil
}
