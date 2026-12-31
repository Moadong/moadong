package moadong.user.payload.response;

public record StudentAppSession(String accessToken, String refreshToken, boolean isNewUser) {
    @Override
    public String toString() {
        return "StudentAppSession[redacted]";
    }
}
